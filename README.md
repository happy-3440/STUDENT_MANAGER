# Student Manager

Open [Student Manager](https://student-manager-study-studio.freshdandelion3.chatgpt.site) for academics, attendance, tasks, notes, life planning, practice logs and the Skill Orbit learning journeys. The hosted edition uses Sites sign-in and an account-specific R2 object for study progress. Each change is saved to the device before upload. Conflicting edits offer a choice between the cloud copy and the local edit. Wallet cards and uploaded documents stay on the device.

## Project layout

| Directory | What to edit |
| --- | --- |
| hosted/site | Main app screens, local Node companion, and both Skill Orbit editions. The current journey ships as journey.js and journey.css. |
| hosted/site/cloud.js | Account-scoped browser storage, pending saves and conflict resolution. |
| hosted/worker | Hosted API, request identity, persistent workspace storage, and the adapter to the original Spring email-account service. |
| backend and infrastructure | Existing Spring Boot API, Flyway migrations, PostgreSQL and Docker Compose. |
| roadmap | React project for the earlier curriculum and editable four-year journey component. The earlier curriculum build does not regenerate the newer single-file journey. |
| android | WebView wrapper and signed APK build. Connected workspace opens the hosted edition in the browser. |

## Verify and release a web change

Use Node 22 or later. From the repository root run:

```sh
node --test hosted/test.mjs
node --test roadmap/tests/*.test.js
node hosted/build.mjs
node --check hosted/dist/server/index.js
```

The hosted build uses the checked-in assets. It packages the public files into the Worker. The local Node companion, private settings and Android signing material are excluded from that bundle.

Push changes to this repository and check the Student Manager workflow. To publish the same change, use the Sites release workflow from a clean copy of the hosted directory, keeping the project ID in hosted/.openai/hosting.json and the BUCKET binding. Run the tests and build above and save/deploy the new version to the existing Site. Its URL and stored workspace objects persist. A GitHub push alone runs verification. Publishing the Sites version is a separate release step.

## Run locally and build Android

Run `node hosted/site/server.mjs` and open http://127.0.0.1:4173 for the local companion. Its optional GitHub OAuth and AI settings are documented in [the local guide](hosted/site/START-HERE.md). The hosted workspace uses Sites authentication independently of the original Render service. Email login in the original app still depends on that Spring deployment. See [the backend guide](docs/spring-backend.md) for the PostgreSQL API and migrations.

Run android/build.ps1 on Windows with the JDK, Android build tools, and android.jar paths. Use -SigningDirectory to select the existing signing files for an update. Keep those files private. The APK supports offline device storage and opens the hosted workspace through the connected-workspace action.
