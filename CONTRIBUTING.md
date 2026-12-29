# Contributing to Ustaad

A useful first contribution can be as small as a clearer Tamil hint or an example of a wire that should have passed the checker.

1. [Search existing issues](https://github.com/vtrsharvin-sj/Ustaad/issues) and describe what a learner was trying to do. For a private report, follow [Security](SECURITY.md).
2. [Set up the frontend](docs/ustaad/setup.md) in a branch of your fork. Reproduce the behaviour as a guest before changing it.
3. Make one focused change. Include a test for behaviour changes and a before-and-after screenshot for visible changes. Use sample projects and hide personal information.
4. Open a pull request against `main`. Explain what you checked and what still requires hardware or a live service.

## Where to work

| Change | Files to start with |
| --- | --- |
| Topic title, wording or step | [Course sources](frontend/src/ustaad/lessons) and [course map](docs/ustaad/course.md) |
| Hindi or Tamil | [Interface strings](frontend/src/ustaad/i18n) and [topic translations](frontend/src/ustaad/lessons/i18n) |
| Wiring, grading or progression | [Pure rules](frontend/src/ustaad/core) and [tests](frontend/src/__tests__/ustaad) |
| Projects, saves or account sync | [Services](frontend/src/ustaad/services) |
| Tutor request or model | [Development routes](backend/app/api/routes/ustaad.py) and [deployment routes](deploy/instabox/app/api/routes/ustaad.py) |

Keep the five modules, topic IDs `l1`–`l50`, assessment positions and saved progress compatible. Keep code, pin labels, units and interpolation variables intact during translation. Confirm that retrying a step cannot award the same XP twice. Use the same terms learners see in the app.

## Checks

Run these from `frontend/`. The first command runs the Ustaad unit, component and property tests. It does not exercise physical boards or a paid provider.

```bash
npm run test:ustaad
npm run tsc
npx vite build
```

For a short feedback loop, use `npm test -- src/__tests__/ustaad/accountMerge.test.ts` or substitute the file relevant to your change.

For browser work, start the local development servers, then run the following in another terminal from `frontend/`. The browser suite needs Chromium. Check the individual spec for any additional fixtures.

```bash
npx playwright install chromium
npm run e2e:ustaad -- a11y
```

For documentation, run `node scripts/check-ustaad-docs.mjs` from the repository root. Check the rendered result on GitHub in light and dark modes. Describe screenshots in alt text.

Keep local environment files, generated builds, personal backups and recording assets out of commits. Review [the project licence](LICENSE) and retain attribution for upstream work.
