//! A small local embedding model that gives the doc graph its semantic links: which blocks say related
//! things without a link between them, and which blocks a query means when it shares no words with them.
//!
//! Model2Vec potion-base-8M: static embeddings, about 30 MB, CPU only, thousands of texts a second, no
//! server and no API cost. It is fetched once into the Hugging Face cache. Without it (offline, or
//! ARCHETURE_SEMANTIC=0) the graph has no semantic links, and everything else works as before.

use model2vec_rs::model::StaticModel;
use std::collections::{BTreeSet, HashMap};
use std::hash::{DefaultHasher, Hash, Hasher};
use std::sync::{Mutex, OnceLock};

const MODEL: &str = "minishlab/potion-base-8M";

/// Texts with fewer words say nothing to compare, for example a table with only its header.
const MIN_WORDS: usize = 4;

/// The model, loaded once for the process. None when it is turned off or cannot be loaded.
fn model() -> Option<&'static StaticModel> {
    static M: OnceLock<Option<StaticModel>> = OnceLock::new();
    M.get_or_init(|| {
        if std::env::var("ARCHETURE_SEMANTIC").is_ok_and(|v| v == "0") {
            return None;
        }
        StaticModel::from_pretrained(MODEL, None, Some(true), None)
            .map_err(|e| eprintln!("The semantic model is not available, so the doc graph has no semantic links: {e}"))
            .ok()
    })
    .as_ref()
}

/// The words of a block for the model: no markup, no table rules, no header rows (they are the same
/// in every table of a kind), and in a key-value block only the values.
pub fn text(content: &str, render_as: &str) -> String {
    let lines: Vec<&str> = content.lines().map(str::trim).collect();
    let rule = |l: &str| l.starts_with('|') && l.chars().all(|c| matches!(c, '|' | '-' | ':' | ' '));
    let mut out = vec![];
    for (i, l) in lines.iter().enumerate() {
        if l.starts_with('|') {
            if rule(l) || lines.get(i + 1).is_some_and(|n| rule(n)) {
                continue;
            }
            let cells: Vec<&str> = l.trim_matches('|').split('|').map(str::trim).collect();
            let skip = usize::from(render_as == "keyvalue");
            out.push(cells[skip.min(cells.len())..].join(" "));
        } else {
            out.push(l.trim_start_matches(['#', '>', '*', '-', ' ']).to_string());
        }
    }
    let s = out.join(" ").replace(['`', '*'], "");
    if s.split_whitespace().count() < MIN_WORDS { String::new() } else { s }
}

fn key(t: &str) -> u64 {
    let mut h = DefaultHasher::new();
    t.hash(&mut h);
    h.finish()
}

/// Vectors of `texts`, or None without the model. A text seen before comes from memory, so after a
/// change only the changed blocks are encoded.
fn embed(texts: &[String]) -> Option<Vec<Vec<f32>>> {
    let m = model()?;
    static CACHE: OnceLock<Mutex<HashMap<u64, Vec<f32>>>> = OnceLock::new();
    let mut cache = CACHE.get_or_init(Default::default).lock().unwrap();
    // Old versions of edited blocks pile up in a long session: start again past a few MB.
    if cache.len() > 20_000 {
        cache.clear();
    }
    let new: Vec<String> = texts.iter().filter(|t| !cache.contains_key(&key(t))).cloned().collect::<BTreeSet<_>>().into_iter().collect();
    if !new.is_empty() {
        for (t, v) in new.iter().zip(m.encode(&new)) {
            cache.insert(key(t), v);
        }
    }
    Some(texts.iter().map(|t| cache[&key(t)].clone()).collect())
}

fn dot(a: &[f32], b: &[f32]) -> f32 {
    a.iter().zip(b).map(|(x, y)| x * y).sum()
}

fn unit(mut v: Vec<f32>) -> Vec<f32> {
    let n = dot(&v, &v).sqrt().max(1e-9);
    v.iter_mut().for_each(|x| *x /= n);
    v
}

/// The vectors of a set of texts, centered on their mean: what every block shares (its kind's wording,
/// the project's name) drops out, and what sets a block apart remains.
pub struct Space {
    vecs: Vec<Vec<f32>>,
    mean: Vec<f32>,
}

impl Space {
    /// None without the model, or when fewer than two texts have words.
    pub fn new(texts: &[String]) -> Option<Space> {
        let raw = embed(texts)?;
        let live: Vec<&Vec<f32>> = raw.iter().zip(texts).filter(|x| !x.1.is_empty()).map(|x| x.0).collect();
        if live.len() < 2 {
            return None;
        }
        let mut mean = vec![0.0; live[0].len()];
        for v in &live {
            mean.iter_mut().zip(v.iter()).for_each(|(m, x)| *m += x / live.len() as f32);
        }
        let vecs = raw
            .into_iter()
            .zip(texts)
            .map(|(v, t)| if t.is_empty() { vec![] } else { unit(v.iter().zip(&mean).map(|(x, m)| x - m).collect()) })
            .collect();
        Some(Space { vecs, mean })
    }

    /// For each text, its `k` nearest others at or above `min`: (i, j) with i < j, each pair once.
    pub fn pairs(&self, k: usize, min: f32) -> BTreeSet<(usize, usize)> {
        let mut out = BTreeSet::new();
        for (i, a) in self.vecs.iter().enumerate().filter(|x| !x.1.is_empty()) {
            let mut near: Vec<(f32, usize)> = self
                .vecs
                .iter()
                .enumerate()
                .filter(|(j, b)| *j != i && !b.is_empty())
                .map(|(j, b)| (dot(a, b), j))
                .filter(|x| x.0 >= min)
                .collect();
            near.sort_by(|x, y| y.0.total_cmp(&x.0));
            out.extend(near.into_iter().take(k).map(|(_, j)| (i.min(j), i.max(j))));
        }
        out
    }

    /// The `k` texts nearest to `query` at or above `min`, nearest first.
    pub fn nearest(&self, query: &str, k: usize, min: f32) -> Vec<usize> {
        let Some(q) = embed(&[query.to_string()]) else { return vec![] };
        let q = unit(q[0].iter().zip(&self.mean).map(|(x, m)| x - m).collect());
        let mut s: Vec<(f32, usize)> = self
            .vecs
            .iter()
            .enumerate()
            .filter(|x| !x.1.is_empty())
            .map(|(i, v)| (dot(v, &q), i))
            .filter(|x| x.0 >= min)
            .collect();
        s.sort_by(|x, y| y.0.total_cmp(&x.0));
        s.into_iter().take(k).map(|x| x.1).collect()
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn text_drops_headers_rules_and_keys() {
        assert_eq!(super::text("| ID | Risk |\n| --- | --- |\n", "table"), "");
        assert_eq!(
            super::text("| Key | Value |\n| --- | --- |\n| ID | `TC-001` |\n| Objective | Saving keeps the block. |\n", "keyvalue"),
            "TC-001 Saving keeps the block."
        );
        assert_eq!(super::text("## The **store** keeps the graph", "prose"), "The store keeps the graph");
    }
}
