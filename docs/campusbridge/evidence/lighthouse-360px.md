# Lighthouse accessibility — 360 px phone (R5.3)

Run on the production build (`next start`), mobile emulation 360 × 740 @2x, Lighthouse 12,
headless Chrome. Signed-in pages were audited with a real session cookie.

| Screen | Role | Language | Accessibility |
|---|---|---|---|
| `/campusbridge` (sign in, tour open) | — | English | **100** |
| `/campusbridge/assistant` | — | English | **100** |
| `/campusbridge/opportunities` | student | English | **100** |
| `/campusbridge/resume` | student | English | **100** |
| `/campusbridge/circulars` | HOD | English | **100** |
| `/campusbridge/circulars/[id]` | HOD | English | **100** |
| `/campusbridge/admin` | admin | తెలుగు | **100** |
| `/campusbridge` (dashboard) | HOD | हिन्दी | **100** |

Best Practices was 100 on the first five. Horizontal overflow at 360 px was also checked with
`document.documentElement.scrollWidth === 360` on the sign-in, circular, opportunities and assistant screens.

Re-run on your own machine (fonts then load from Google Fonts):

```bash
npm run campusbridge:prod      # in one terminal
npx lighthouse http://localhost:3000/campusbridge --only-categories=accessibility \
  --form-factor=mobile --screenEmulation.width=360 --screenEmulation.height=740
```
