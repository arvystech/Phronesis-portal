# Class Teacher Result Portal

The `/results` portal uses the Results API and class-scoped HTTP-only session cookie. In local development, requests use the existing `/api-proxy` path, which forwards them to the backend. In production, requests go directly to the API host configured in `assets/js/api.js`.

## Connected routes

- `GET /results/classes` loads the login class list.
- `POST /results/auth/login` signs in with `{ "classId": 3, "password": "..." }`.
- `GET /results/auth/me` supplies the assigned class, teacher, active session, and term.
- `POST /results/auth/logout` ends the session.
- `GET /results/classes/:classId/students` loads the class roster.
- `POST /results/classes/:classId/students/:studentId/passport` accepts a multipart form upload with the image in the `passport` field and returns the saved passport URL. The backend must authorize the teacher for the class and student, validate image content and size, and persist the image URL on the student record.
- `GET /results/classes/:classId/subjects` loads the class subject list from the school subject records. It must include every subject teachers can grade, whether its exam was taken on paper or as a CBT; the Results portal does not use the CBT subject list.
- `GET /results/classes/:classId/students/:studentId/scores` loads saved scores for the active period.
- `PUT /results/classes/:classId/students/:studentId/scores` saves completed subject scores with `sessionId`, `termId`, and optional `notOfferedSubjectIds` for subjects the student does not take.
- `GET /results/classes/:classId/standings` loads class rankings.
- `GET /results/classes/:classId/students/:studentId/results` loads the result modal detail.

The API client sends requests with `credentials: 'include'`, handles JSON errors, and includes a CSRF token when the API provides one. The backend remains responsible for class authorization, mark validation, score calculations, grades, and competition ranking.

## Expected response fields

The portal accepts camelCase or snake_case names for the common IDs, names, and score fields. The login class list should include an ID and display name. `/auth/me` should include `classId`, `className`, `teacherName`, `sessionId`, `termId`, and optional session/term display names. Student and subject lists should include stable IDs. Saved and detailed results should identify each subject by `subjectId` and return the raw marks plus backend-calculated `totalCA`, `finalTotal`, `percentage`, and `grade` where applicable.

Score saves may include any number of complete subject score objects. A subject omitted from `scores` remains pending and must not be treated as zero or assigned an F. Each score object still contains all four marks (`ca1`, `ca2`, `ca3`, `examination`); partial marks for one subject are not saved. Repeated saves must upsert submitted subject scores without deleting scores already saved for other subjects.

The grade scale is A: 80–100, B: 70–79, C: 60–69, D: 50–59, E: 40–49, and F: 0–39. The backend must use these bands for saved results and standings; the score-entry page previews the same bands. Existing grades should be recalculated if the backend stores grade values instead of deriving them when read.

Each student result also has an optional report-card teacher comment, scoped to the student, class, session, and term. The score-save request accepts `teacherComment` (up to 500 characters); it can be saved even when no score rows are submitted. The score-read response should return `teacherComment` at the result level, and the student result/report-card response should expose it for printing. Store it on the student result header (for example, `student_results.teacher_comment`), not on an individual subject row. If omitted by other clients, preserve the existing comment; an explicitly submitted empty string clears it.

The optional `notOfferedSubjectIds` array marks subjects that a student does not take. The backend must persist this status separately from a numeric score, exclude these subjects from grade calculations, averages, completion checks, and rankings, and return `notOffered: true` (or `status: "not_offered"`) from score and result reads. A later save should be able to clear this status by removing the subject ID and submitting a score for it. The standings response should expose saved-but-incomplete students with an incomplete status so the score-entry list can show “In progress,” while leaving them unranked. Persisted calculations and rankings from the backend are authoritative.
