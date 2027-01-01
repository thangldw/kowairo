# Roadmap

Status: done / partly / open. "Paid" marks what people usually pay for in comparable apps.

## A. Scoring and feedback
1. done — Score any sentence of your own ("Câu của tôi"): on-device g2p for all three languages.
2. done — Per-sound scoring of free speech in English (and Japanese, Mandarin) from the transcript.
3. partly — Pronunciation index (share of sounds heard as intended) with month-to-month change; the app's own measure, not a standard scale. Paid.
4. done — Animated mouth diagrams: each diagram moves from rest to the sound's position on request (interpolated between two drawn poses, not traced from articulatory recordings).
5. partly — Native pitch contour on the chart and alternating playback, where a native recording exists (no spectrogram).
6. done — Flagged sounds explained in words by Claude (text only is sent).
7. partly — Phrasing for Japanese lesson sentences: a pause inside a word-with-particle is flagged (validated on JSUT, see README). Emphasis is still unscored, and the learner's own sentences have no word boundaries yet.

## B. Content
8. partly — Shadowing library: 24 native clips per language with text and translation (general topics, FLEURS), other native readers for many of them; work-topic clips still open.
9. partly — Goal packs: interview, client meeting, phone, presentation (six sentences each per language, added to own sentences). No keigo or IT-English course yet.
10. partly — Sounds Vietnamese speakers find hard, each opening a drill (list from teaching literature, not measured). Not a full course.
11. done — Dictation at natural speed on the library clips, compared by sound.
12. partly — Numbers, prices, times and dates generated daily by rule (names and addresses open).
13. partly — Imported audio is cut into sentences (max 3 minutes) and each can be transcribed on the device; no link import.
14. partly — Native recordings for the whole course: 24 of 313 found words (run tools/fetch-native-audio.py).
15. partly — Choice among the device's voices (male, female, regional where installed) and four speeds. No extra voices are shipped.

## C. Conversation and free speaking
16. done — Scripted conversation without an API key (3 scenes per language).
17. partly — Hands-free conversation: recording starts when the partner stops speaking and ends on silence (no interrupting). Paid.
18. done — Scenes you describe yourself (meeting, job description).
19. done — Report after a conversation. Paid.
20. done — Corrections saved as review cards.
21. partly — Free speaking covers pace, pauses, range and (English) rhythm; fillers are not counted because the recogniser drops them.
22. done — Reverse interpreting on the library sentences (Vietnamese prompt, compared by sound).

## D. Path and motivation
23. done — Voice check on first use with a five-sided profile that picks the daily exercise and asked for again after 30 and 90 days, with the first and latest recordings side by side. The older quick check also samples the sound inventory when per-sound scoring is on. Paid.
24. done — Goal with a date: pace per day, daily session sized to match. Paid.
25. done — Weekly progress; first and latest recordings kept for your own sentences.
26. partly — Daily reminder in the desktop app (while it is running); none on the web.
27. done — Family profiles: separate progress, goal, own sentences and weak sounds per person. Paid.
28. partly — Desktop app: sync through a shared folder (one backup file, taken whole; asks when both sides changed). iPhone joins by importing that file by hand.

## E. Platform
29. open — Native iPhone and iPad app. Paid.
30. partly — Hands-free listen and repeat in the app (no CarPlay).
31. done — Desktop app: copy text anywhere, press Cmd Shift K, and it opens as a sentence to practise.
32. partly — Free speaking accepts a recording made elsewhere (first 120 s, treated as one voice). No speaker separation for meetings.
33. partly — Desktop app for macOS, Windows and Linux. It tells you when a newer release is out (daily check against GitHub Releases, or the button in the menu) and can run the web part from a git clone, so `git pull` updates it. It does not install updates itself, and nothing is code-signed (needs an Apple Developer ID and a Windows certificate).

## F. People
34. open — Periodic review by a native teacher. Paid.
35. partly — Household board across the profiles on one device (takes, share right, days, streak over seven days). No live pair practice.

## G. Added on request
36. done — Mini-stories (listen and answer, after Effortless English / TPRS): hear a story, its words, answer easy questions aloud (transcribed on the device, checked by sound against the key phrase), then hear it retold in another tense or person. Two bundled stories per language; new ones written by Claude with a key.
37. done — Appearance: light, dark or follow the system, and three text sizes (menu, Giao diện).
38. done — Motivation: shadowing stars and personal bests per library phrase, A/B playback (model then you), badges for streaks, takes, shadowing, dictation and stories, and a small celebration for records, badges and good sessions.
39. done — Study less, gain more: "Sửa lỗi nhanh" (about 2 minutes on the items you miss most), a daily ring of 20 takes, and Kowa, a mascot that greets you and reacts to your session.
40. done — Sentence practice as a loop on the native melody: the whole sentence, the phrases that came out weakest, the whole again, then hear before and after; finished sentences return after 2, 6, 18... days. One correction per take. English phrases are cut by hand, Japanese and Chinese by punctuation and pauses. Open: a check on real Vietnamese learners.
41. done — Practice labs, two per language: how letters, kana, pinyin and characters are read, and the rules of stress, pitch accent and tone, with listening, ten-question rounds, tests and word search; missed words go to speaking practice.
42. done — 30-second reading (`#/reading`): read one passage, see the share of sounds heard as intended, the sounds that most give the accent away, how to make each one and a drill for it; the last score is kept for comparison. It does not guess where the speaker is from.
43. partly — Learning path: Japanese opens on 16 units of five steps each, a proposed starting unit and one button a day; nothing is locked. Open: Mandarin and English, and a native speaker reading the path's sentences.
