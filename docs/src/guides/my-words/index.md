---
title: Teach Sokgi your words
description: Add names and technical terms so that Sokgi spells them right, and correct words that are often misheard.
---

# Teach Sokgi your words

Names, products, and technical terms are often misspelled. Write them down once, and Sokgi gets them right more often.

## Add a word

1. Open the right sidebar (`⌘⇧\`, or `Ctrl+Shift+\` on Windows) and find **My words**.
2. On the left, type the wrong spelling that you see in your transcripts, such as “Dockling”. On the right, type the correct word, “Docling”, and press `Return` (`Enter`). Sokgi replaces the wrong spelling from now on.
3. Click a word in the list to change it. If it gets misheard in several ways, separate them with commas on the left: “Dockling, docking”.

You can leave the left field empty for a word that hasn't been misheard yet. Only some models can use such a word; see the table below.

A word counts only for this session. For words you always need, such as your own name, turn on **Use in all sessions**. They have a globe next to them.

You can add words before or during a recording. For a file that you import, only the words for all sessions count.

## Which models can use the list

| Model | Uses the words as hints | Replaces wrong spellings |
| --- | --- | --- |
| Qwen3-ASR in older sessions | Yes | Yes |
| Cohere Transcribe 2 Nano, Cohere Transcribe 2, KoASR Nano 450M, TinyASR, Apple Speech | No | Yes |

For models that only replace spellings, add the spelling you see in the transcript under **Heard as**.

## Correct text that is already there

New words only affect what is said from then on. For the lines a session already has:

- Click **Correct this session** to replace the wrong spellings. You can undo it right after.
- With a Qwen model, click **Re-transcribe** to use the words as hints too. This replaces the whole transcript, including your own corrections.

## What to expect

- Write words, not instructions. “Always write Docling” can make things worse, because the model doesn't follow orders.
- Write a word in the script you want to see. With “fibrinogen” in the list, a Korean lecture may get mixed words such as “피브린ogen”.
- Keep the list short and about the topic. Words that don't belong to the recording can cause mistakes elsewhere.
- Only whole words are replaced. Korean endings stay, and change with the word if they have to.
- Very short spellings can also be found in other words. Sokgi warns you about those.
