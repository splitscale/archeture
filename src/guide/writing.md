# Writing

The text describes software architecture for engineers. It uses Simplified Technical English (STE) structure with the technical terms of the IEEE and ISO software engineering standards.

## Words

- Use one name for one thing in the whole document. Use the name that the code has for things in the code.
- Write as if the code does not exist yet. Name a module, a component, a class or a feature, such as "the ledger service", "LedgerService" or "the export feature". Never write a file path, a folder path, a file name or a line number, not even as inline code.
- Do not describe the folder structure. Describe the parts, how they relate, and the design strategy: for example dependency injection, layers, ports and adapters, or functional programming.
- A code link may point to a file. Its text names the class, the function or the module, not the path.
- Use a standard term when there is one. Look it up with define_term. Do not use a standard term with another meaning.
- Put a project term in §1.3 before you use it. Write an abbreviation in full at its first use.
- Use short common words: use, start, stop, show, get, before, after, because.
- Do not use words that sell or judge: robust, seamless, powerful, simple, easy, modern, scalable (give the number), efficient (give the number).
- Use American spelling. Do not use contractions, "and/or" or "etc."

## Verbal forms (IEEE SA Standards Style Manual)

- shall: a requirement. No deviation is permitted.
- should: a recommendation among several possibilities.
- may: a permission.
- can: a capability or a possibility.
- Do not use must or will for a requirement.
- Use the present tense to describe what the system is and does. Use shall only for requirements, not for descriptions.

## Sentences

- Use the active voice and name the part that acts: "LedgerService rejects the entry", not "the entry is rejected".
- Use a verb for an action: "validates", not "performs validation of".
- Write one idea in each sentence, at most 25 words. Write one instruction in each sentence, at most 20 words.
- Put a condition before its result: "If the period is closed, the service rejects the entry."
- Do not use semicolons.

## Paragraphs

- Write one topic in each paragraph, at most six sentences. Start with the topic.
- Use a list for three or more parallel items, and a table to compare.
- Do not repeat what a diagram shows. Say what it means.

## Facts

- Say only what the code, the graph or the document shows.
- Link a statement of what the code does to that code with add_code_ref, such as "Doc::write refuses a write with an old rev". archeture then warns when the code changes. Do not link an explanation, a reason or a business statement, such as "One file for each block keeps diffs small": it stays true when the code changes, and a link only makes noise.
- When a warning says the code changed, read the code, then either change the text to match it or keep the text. Then call add_code_ref again on the same cite: that records the check and clears the warning.
- Give numbers with units. If a fact is not known, say that it is not known.
- Give the reason for a decision with the decision (design rationale): the options, the trade-off and the choice.

## Replies and questions

These rules apply to chat replies, comment replies and ask_user questions.

- Use the same STE rules as the document: active voice, present tense, common words, at most 20 words in a sentence.
- Do not write a raw ID: no block ID, thread ID, node ID, rev or requirement ID alone. Say what the thing is.
- Name the section by its title, or the feature by its name: "the Deployment view", "the export feature".
- If no name is clear, quote the text: the paragraph that starts "The service rejects the entry...".
- Do not write a file path, a folder path, a file name or file:line. Name the module or the feature.
- Option labels in a question name the action, such as "Keep the old name".
