# How Quizlet works, and where Recall stands

Researched 2026-12-29 from Quizlet's public help center and engineering blog. Nothing here comes from
Quizlet's code or private APIs. The blog posts are from 2017 and 2022, so today's Learn may differ.

## Learn

- **Which card next.** A logistic regression predicts the chance you'd get each term right now, and Learn asks
  the lowest ones first. Its inputs are the correctness of recent answers (the last one matters most), time since
  the last answer, time between the previous two answers, and direction. Term → definition and
  definition → term count as separate facts. [1]
- **Which question.** New terms start as multiple choice with four options, then move to recall. True/false and
  "none of the above" were tested and dropped, because people guessed or gave up more. [2]
- **When a term is done.** It has to be answered correctly by recall, either typed or as a self-graded flashcard.
  Long or image-only answers use the flashcard, since typing them isn't practical. [2]
- **Why not only spaced repetition.** 95% of users study a set on four days or fewer, so Learn also has to
  work the night before a test. [1]
- **Options.** Goal, answer side, starred only, shuffle, question types, grading level, retype missed answers. [3]
- **Streaks.** Shown after five first-try correct answers in a row; "I was correct" keeps the streak. [4]

## Grading

| Level | Accepts |
|---|---|
| Relaxed | Same meaning, synonyms, typos (uses a language model) |
| Moderate | Exact answer, with small misspellings and accent errors |
| Strict | Exact answer, ignoring case and punctuation. Default when the two sides are in different languages |

"Require 1 answer only" accepts any one of several answers separated by a comma, slash or semicolon. [5]

## Other modes

- **Flashcards:** browse, sort into Know / Still learning, or spaced repetition. Autoplay, shuffle, audio. [6]
- **Spaced repetition** (web only): Repeat (minutes), Hard (soon), Okay (about a day), Easy (four or more days),
  on keys 1–4, with a limit on new cards per day and a 10 a.m. reminder. [7]
- **Write / Spell:** every term right twice. Write has "Don't know" and "I was correct". Spell plays audio. [8][9]
- **Test:** choose count and question types, starred only, printable. Progress is lost if you leave. [10]
- **Match:** six pairs, and one second added per wrong match. [11]
- **Blocks:** one correct answer earns three pieces; needs six terms. [12]
- **Import:** comma, tab or dash between sides; new line or semicolon between cards. [13]

## What the subscription sells, compared with Recall

| Quizlet Plus feature | Recall |
|---|---|
| Learn beyond a few free rounds | Has it, unlimited. A card is done only after a typed or self-graded answer |
| Test beyond one free test per set | Has it, unlimited |
| Progress by term | Has it |
| Offline study | Has it, and works fully offline |
| Smart grading | Typos, accents, optional parentheses, one of several listed answers, and a strict setting per set. No synonyms |
| Study only starred terms | Has it, in every mode |
| Text-to-speech, Spell | Has both, using the device's own voices |
| Images and rich text | Missing |
| AI practice tests, study guides, Expert Solutions | Missing |

## Sources

1. [Spaced Repetition for All](https://medium.com/tech-quizlet/spaced-repetition-for-all-cognitive-science-meets-big-data-in-a-procrastinating-world-59e4d2c8ede1), Quizlet, 2017
2. [Selecting Question Formats to Maximize the Testing Effect](https://medium.com/tech-quizlet/selecting-question-formats-to-maximize-the-testing-effect-7917226a2667), Quizlet, 2017
3. [Studying with Learn](https://help.quizlet.com/hc/en-us/articles/360030986971-Studying-with-Learn)
4. [Answer Streaks](https://help.quizlet.com/hc/en-us/articles/40011154960653-Studying-with-Answer-Streaks)
5. [Grading options](https://help.quizlet.com/hc/en-us/articles/360048313652-Using-grading-options-US)
6. [Flashcards](https://help.quizlet.com/hc/en-us/articles/360030988091-Studying-with-Flashcards)
7. [Spaced Repetition](https://help.quizlet.com/hc/en-us/articles/48324742264077-Studying-with-Spaced-Repetition)
8. [Write mode](https://help.quizlet.com/hc/en-us/articles/360030990531-Studying-with-Write-mode)
9. [Spell mode](https://help.quizlet.com/hc/en-us/articles/360030645752-Studying-with-Spell-mode)
10. [Test](https://help.quizlet.com/hc/en-us/articles/360030642972-Studying-with-Test)
11. [Match](https://help.quizlet.com/hc/en-us/articles/360031183611-Playing-Match)
12. [Blocks](https://help.quizlet.com/hc/en-us/articles/37203179032717-Playing-a-game-of-Blocks)
13. [Importing content](https://help.quizlet.com/hc/en-us/articles/360029977151-Creating-sets-by-importing-content)
