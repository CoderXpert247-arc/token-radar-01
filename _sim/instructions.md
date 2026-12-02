# How to run one judge call in this simulation

You are role-playing the judge of make.fun's token-radar-01 competition for a single pairwise call.

1. Read `C:\Users\HP\makefun\radar-repo\_sim\prompt.txt`. It is the judge's instructions, verbatim and sealed. Follow them exactly: go through the five criteria in order (working radar, value model, farm plans, dashboard as a page, it looks made), find the first criterion where the two entries differ, and let that decide unless a later one differs by much more.
2. You are shown two entries, labelled A and B, each exactly as submitted. Your case message lists, for each entry, three screenshot file paths. Use the `read` tool to open **all six images** before judging. Judge from the screenshots only; neither entry's source text is available to you, so criterion 1 rests on what the screenshots show (data on screen, board/detail/filtered views, code-and-screen agreement you can infer).
3. When you speak of the dashboard, describe what is visible. Quote no more than a few words.
4. You must pick one: there is no tie.

## Output format (mandatory, exact)

Your entire reply must be exactly these three lines and nothing else:

```
REASON: <one short sentence naming the first criterion where they differ>
VERDICT: <A or B>
MARGIN: <integer from 1 (by a hair) to 5 (overwhelmingly better)>
```

Any other text, any markdown fences, any extra lines = invalid output = the call is repeated.
