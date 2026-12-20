# Art samples (throwaway)

Run `python3 build.py`, then serve this folder and open `index.html`. Downloads go to `assets/`, which is git-ignored.

| Source | Licence read | What is used here |
|---|---|---|
| Workout Guide (bryllim) | Code MIT; art CC BY-SA 4.0, credit required, adapted art stays CC BY-SA | 30 SVG frames, recoloured |
| RepDB free tier | In-app use with a visible credit; no redistribution; no use as generative AI input | 18 flat images, never committed |
| free-exercise-db | Unlicense (public domain) | 16 photos |
| body-muscles 1.0.0 | Apache-2.0, has a NOTICE file to keep | Muscle map |
| musclemapjs | MIT | 3 project screenshots |

## Findings

- Path morphing does not work: the push-up frames hold 27, 52 and 21 separate shapes, so they cannot line up. Frames cross-fade instead.
- Workout Guide's middle frames often use thicker lines than the others, so the outline pulses as it moves.
- Frame order differs by source and exercise, so the app must store it per exercise.
- free-exercise-db has no photos for burpees or jumping jacks. RepDB has one frame for burpees.
