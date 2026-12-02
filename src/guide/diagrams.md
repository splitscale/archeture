# Diagrams

The layout rules follow Geert Bellekens, "UML Best Practice: 5 rules for better UML diagrams" (bellekens.com, 2012). The numbers are archeture's limits.

## 1. Less is more

- Give each diagram one message for one audience. Name it in the overview sentence of the discussion.
- A reader can read it on one A4 page: at most 15 elements and 20 lines, and at most 7 participants in a sequence diagram.
- If it is larger, make two diagrams, each for one aspect. Leave out members and lines that do not serve the message.

## 2. No crossings

- No two lines cross. Declare elements in reading order, next to the elements that they connect to.
- If lines still cross, the diagram shows too much or two aspects: split it. If it is small and lines still cross, look for a design flaw and report it.

## 3. Orthogonal lines

- Lines go horizontally and vertically. The renderer does this. Do not set another curve or layout in the source.

## 4. Parents up

- The parent of a generalization or a realization is above its children, and arrows point up.
- In Mermaid, write the parent first: `Parent <|-- Child`, `Interface <|.. Class`. Do not use `direction LR` with a hierarchy.

## 5. Tidy up

- Use one level of abstraction and one kind of element for one kind of thing.
- Use short labels of similar length. Use the names in the code.
- Do not style elements: no style, classDef, linkStyle, themes or init directives.
- Label each line with a verb or a message, when its meaning is not clear.

## UML

- One sequence diagram shows one operation or one scenario.
- Show a property of a simple type as an attribute, and a property that is another class of the model as an association.
- Use composition only when the part cannot exist without its whole and has one owner. Otherwise use a plain association.
- Give multiplicities at both ends of an association, when they are known.
