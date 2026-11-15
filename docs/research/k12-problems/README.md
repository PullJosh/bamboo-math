# K–12 problem sample

A representative sample of the problems given in US K–12 math classes, gathered to decide what `structs` must represent, what `compute` must do, and what a graphing package must compute to draw. The coverage todo list built from it is [`docs/k12-coverage-todo.md`](../../k12-coverage-todo.md).

## The sample

| File                                                 | Band                                                | Items   |
| ---------------------------------------------------- | --------------------------------------------------- | ------- |
| [grades-k-2.md](grades-k-2.md)                       | Kindergarten–Grade 2                                | 109     |
| [grades-3-5.md](grades-3-5.md)                       | Grades 3–5                                          | 145     |
| [grades-6-8.md](grades-6-8.md)                       | Grades 6–8                                          | 131     |
| [algebra-1-geometry.md](algebra-1-geometry.md)       | HS Algebra 1 and Geometry                           | 153     |
| [algebra-2-precalculus.md](algebra-2-precalculus.md) | Algebra 2, Trigonometry, Precalculus                | 146     |
| [calculus-statistics.md](calculus-statistics.md)     | AP Calculus AB/BC, HS and AP Statistics/Probability | 133     |
| **Total**                                            |                                                     | **817** |

Each file walks its band's standards domain by domain, so every Common Core cluster (and the AP course units for calculus and statistics) has at least one item. Each item lists the problem as students see it, the notation it uses, what students do, the expected answer form, the visual it shows and what drawing that visual needs, and its source. Each file ends with four inventories: notation, operations, non-symbolic work, and graphing.

## Sources

Every file has its own sources table with URLs and licenses. Across all six:

- Common Core State Standards text, used as the coverage checklist for every band.
- Illustrative Mathematics K–5, 6–8, Algebra 1, Geometry and Algebra 2 practice problems (CC BY 4.0), quoted.
- OpenStax _Prealgebra_, _Elementary Algebra_, _Precalculus_, _Calculus_ and _Introductory Statistics_. Short items are quoted from the CC BY books; _Precalculus_ asks not to be ingested by generative AI, so its items are item types in our own words.
- NY State Regents exams (Algebra I, Geometry, Algebra II) and Grades 3–8 released items, Texas STAAR released tests, Texas TEKS, EngageNY/Eureka Math, College Board AP Course and Exam Descriptions and released free-response pages, and Kuta Software topic lists.

## Caveats

- **Many items are reworded, not real released items.** Several state-test and AP PDFs could not be turned into text. Items credited to NYSED Grades 3–8, STAAR, Eureka and AP free-response questions are mostly item _types_ written in our own words, and each file says which. The Algebra I, Geometry and Algebra II Regents items were extracted from the PDFs, then paraphrased.
- **Common Core plus Texas.** State standards beyond Common Core and TEKS (for example Virginia SOL) were not walked.
- **Counting is by item, not by weight.** The sample shows what appears, not how often. A topic with one item may fill a month of class.
