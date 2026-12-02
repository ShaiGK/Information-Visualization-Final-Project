# Usability test kit (Sprint 3, T1)

Organizer: Spencer. Everyone runs at least one session.

## Goal

Find out whether someone outside our team can use the three linked views to answer the questions our tasks describe, and what they find hard to read. We write the results into the Usability testing part of the Design Process section on the page.

## Participants

Two or three people who are not on our team and have not seen the page. A researcher from Professor Solomos's lab is the best fit for our user profile. A classmate who is comfortable reading charts is a good second choice. Record a role (for example "PhD student, security"), not a name.

## Setup (about 5 minutes before)

1. Pull `main` and run `python3 -m http.server 8000` in the repository folder.
2. Open `http://localhost:8000` in Chrome, scroll to the views, and press Escape so nothing is selected.
3. Have this file open to take notes. Use a timer on your phone.
4. Ask whether it is OK to take notes. Only record audio if they agree.

## Introduction (read aloud, about 1 minute)

Our interview showed that too much background takes over the session, so keep to this script.

> "Websites can recognize a device without cookies by running small tests on it. This is called fingerprinting. Our data comes from running a set of WebGPU tests, which run on the graphics card, on 76 phones, tablets and computers, many times each. A good test gives the same answer every time on the same device, but different answers on different devices.
>
> The page has three linked charts. I'll ask you to do a few things with it. Please think out loud as you go: say what you're looking at and what you expect to happen. We're testing the page, not you, so anything confusing is useful for us. I won't help unless you're stuck for a while."

## Tasks

Read each task aloud. Don't point at the screen. Start the timer when you finish reading and stop it when they give an answer or give up. If they are stuck for about 2 minutes, give the hint, and mark the task as "with hint".

| # | Task (read aloud) | Our task | Expected answer | Hint if stuck |
|---|---|---|---|---|
| 1 | "Which tests would you recommend writing up, and why?" | 3, 1 | WebGPU features and WebGPU limits, because they are both stable and give many distinct results | "Look at the shaded box in the first chart." |
| 2 | "Which operating system gives the slowest GPU times?" | 2 | Windows, about 165 ms. Bonus: they notice the note that the Windows machines are VMs with a software renderer | "Look at the vertical axis of the third chart." |
| 3 | "Select all the Android Chrome devices. How spread out are their timings compared with the Macs?" | 2, 1 | Clicks the Android Chrome box; says Android is much more spread out (roughly 2 to 30 ms) than macOS (roughly 1 to 4 ms) | "Try clicking on a box." |
| 4 | "Find the devices whose typical time is between 1 and 3 ms. Which operating system are most of them?" | 2 | Brushes the CDF from 1 to 3 ms; mostly macOS (12 of 19), plus some iPads and 3 Android phones | "Try dragging across the second chart." |
| 5 | "Is Safari on iPhones steadier or less steady than Chrome on Macs?" | 1 | Less steady: the iOS box is taller and has more outliers | "What does the height of a box tell you?" |
| 6 | "Click the WebGPU features point. Which kind of device shares its most common result?" | 4 | Clicks the point and reads the details panel: 11 iPhone and iPad configurations share one feature set | "Look at the panel on the right after you click." |
| 7 | "Get the page back to how it looked when you started." | none | Escape, or the Clear button in the details panel | "Is there anything in the details panel?" |

## What to write down for each task

- Completed: yes, with hint, or no
- Time in seconds
- What they tried first, and any wrong turns
- Anything they said out loud that shows confusion, such as "what does this axis mean?" (short quotes are fine)

## Questions after the tasks (about 3 minutes)

1. Which chart was the most useful, and which was the least useful? Why?
2. Was anything about the colors, axes or labels confusing?
3. Did you notice that selecting in one chart changed the others? When did you first notice?
4. If you had to show a reviewer which tests work, what would you screenshot?
5. Is there anything you expected to be able to do but couldn't?

## Notes template (copy once per participant)

```
Participant: P1    Role:                 Date:            Session run by:

Task 1  Completed: yes / hint / no   Time:    s
        Notes:
Task 2  Completed: yes / hint / no   Time:    s
        Notes:
Task 3  Completed: yes / hint / no   Time:    s
        Notes:
Task 4  Completed: yes / hint / no   Time:    s
        Notes:
Task 5  Completed: yes / hint / no   Time:    s
        Notes:
Task 6  Completed: yes / hint / no   Time:    s
        Notes:
Task 7  Completed: yes / hint / no   Time:    s
        Notes:

After-task answers:
1.
2.
3.
4.
5.

Biggest problems seen (most serious first):
-
```

## After all sessions

1. As a team, list every problem that came up, how many participants hit it, and how serious it was (stopped them, slowed them, or annoyed them).
2. Fix the most serious problems first. Note anything we decide not to fix and why.
3. Replace the placeholder in the Usability testing part of `index.html` with one or two paragraphs: who the testers were (roles only), what went well, what they found hard, and what we changed.
