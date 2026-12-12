# Security Review Summary

## Scope and validation

The earlier read-only review reported no findings in the changes it examined. A final implementation review identified the outstanding issues below; this report is not a full-project security clearance.

Validation completed:

- Backend JavaScript syntax checks passed.
- Three focused backend security tests passed.
- Student UI, admin UI, and user portal production builds passed.
- Production dependency audits reported zero vulnerabilities for the backend and root dependencies.
- CORS preflight allowed the configured LAN origin and withheld permission from an unconfigured origin.

## Findings

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🟠 HIGH | [user-portal/src/context/AuthContext.jsx](user-portal/src/context/AuthContext.jsx#L44) | 44 | Access and refresh tokens remain in browser-accessible localStorage, so an XSS could steal and replay sessions. | 9/10 |
| 2 | 🟠 HIGH | [backend/src/controllers/complaintsController.js](backend/src/controllers/complaintsController.js#L129) | 129 | Complaint images are uploaded as public Cloudinary assets and their direct URLs are retained, bypassing API authorization for anyone holding a URL. | 8/10 |
| 3 | 🟡 MEDIUM | [backend/src/controllers/filesController.js](backend/src/controllers/filesController.js#L18) | 18 | Legacy PDFs without `pdfPublicId` are rejected by the protected endpoint, while their original Cloudinary URLs may remain publicly accessible unless migrated or revoked. | 9/10 |

## Recommended follow-up

1. Move access and refresh tokens to secure, HttpOnly cookies and add appropriate CSRF protections.
2. Store new complaint images as authenticated Cloudinary assets and serve them through authenticated, ownership-checked access. Migrate or revoke existing public image URLs.
3. Inventory and migrate or revoke legacy public PDFs; verify document access after migration.

Secret rotation and production database migration status were not verified as part of this review. Do not treat this report or the passing checks above as certification that the application is production-ready.
