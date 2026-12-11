# Security Summary

**Reviewed Files**: 22
**Issues Resolved**: 8

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unauthenticated AI API Routes | `server.ts` | 80 | `/api/translate`, `/api/translate/batch`, `/api/transcribe-voice`, and `/api/demo-call/respond` accepted unauthenticated requests without user verification or per-user throttling. | High | Fixed | Added `requireFirebaseAuth` (`firebase-admin/auth` stateless ID token verification) and per-identity sliding-window rate limiters across all AI endpoints, and updated all client API fetchers to send Bearer tokens. |
| Unsafe Media MIME & Payload Handling | `server.ts` | 21 | Audio/image endpoints forwarded client MIME types directly and lacked strict base64 character validation or prompt control-character stripping. | Medium | Fixed | Added `AUDIO_MIME_ALLOWLIST`, `IMAGE_MIME_ALLOWLIST` (excluding SVG), strict base64 regex + size bounds (`sanitizeBase64Payload`), and `stripPromptControlChars`. |
| Missing HTTP Security Headers | `server.ts` | 485 | Express emitted `X-Powered-By` and omitted `X-Content-Type-Options`, `Referrer-Policy`, and `Permissions-Policy` response headers. | Low | Fixed | Disabled `x-powered-by` and added security response headers including `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and scoped `Permissions-Policy`. |
| Permissive URL & SVG Data URL Validation | `firestore.rules` | 60 | Firestore rules checked string length only on avatar, cover, page website, and status/post media URLs, allowing non-HTTP URL schemes or SVG data URLs. | High | Fixed | Enforced `isSafeHttpUrl`, `isSafeRasterDataUrl` (JPEG/PNG/WebP/GIF only), and `isSafeCoverUrl` across all profile, status, page, group, and feed rules, then deployed rules to Firestore. |
| Overly Broad Status Post Read Rule | `firestore.rules` | 535 | `statusPosts` and `chunks` allowed any signed-in user to read documents by ID even when `audienceType` was `'specific'`. | Medium | Fixed | Restricted `allow get` on `statusPosts/{statusId}` and subcollection `chunks` so `'specific'` audience posts are readable only by `authorId`, users in `allowedViewerUids`, or admins. |
| Unsafe Link & SVG Rendering Sinks | `src/components/ChatViewport.tsx` | 310 | External URLs in messages, page websites, and image sources rendered without explicit protocol/raster filtering; SVG image uploads were also decoded via `Image()`. | High | Fixed | Added `sanitizeSafeExternalUrl` and `sanitizeSafeImageSrc`, blocked `image/svg+xml` and `.svg` files inside `decodeImageFile`, and sanitized all message links, lightbox previews, map links, profile visuals, and page website links. |
| Missing PIN Brute-Force Throttling & Sensitive AutoComplete | `src/components/BiometricLockScreen.tsx` | 25 | Fallback unlock PIN allowed unlimited rapid attempts, sensitive key transfer/backup inputs lacked `autoComplete="off"`, and copied secrets lingered indefinitely on the clipboard. | Medium | Fixed | Added persistent progressive PIN cooldown lockout (30s doubling up to 5m after 5 wrong tries), set `autoComplete="off"`/`"new-password"` on PIN/passphrase fields, and added 45s auto-clear clipboard copying (`copySensitiveTextWithAutoClear`). |
| Lack of Disappearing Messages & Local Data Scrubbing | `src/App.tsx` | 523 | Chats lacked native disappearing message expiration, app/tab switchers exposed unlocked messages, and sign-out left transient caches or device keys behind. | Medium | Fixed | Implemented schema-backed Disappearing Messages (`5m`–`30d`) with live expiration filtering, preview redaction, and auto-cleanup; added Privacy Screen Shield on tab blur + optional immediate lock; and added cache scrubbing + full shared-device key/IndexedDB wipe. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server.ts` | Private Gemini credentials remain in server-side `process.env.GEMINI_API_KEY` and are never exposed to client bundles. |
| Database Access Control | `firestore.rules` | Default-deny root rule with `isVerifiedUser()`, participant `memberUids` enforcement, `request.resource.data.keys().hasOnly(...)` strict schemas, and role-checked admin collections; linted and deployed cleanly. |
| End-to-End Encryption | `src/lib/crypto.ts` | Client-side ECDH P-256 identity keys stored in non-extractable IndexedDB wrappers (`clearline_keystore_v1`), pairwise AES-256-GCM room key wrapping, and PBKDF2-SHA256 (>= 250,000 iterations) encrypted cloud backups. |
| Call Signaling & Cache Isolation | `src/hooks/useVoiceCall.ts` | WebRTC TURN credential caching is keyed per authenticated UID and cleared on user change or sign-out. |

---

## PoC Verification

### Unauthenticated Access & Rate Abuse on AI Endpoints

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing API Authentication & Rate Limiting |
| Impact | High |
| Affected File | `server.ts:80` |
| Test Scenario | `POST /api/translate` sent without an `Authorization: Bearer <token>` header or with a forged token |

#### How It Was Fixed
Added `requireFirebaseAuth` middleware using `firebase-admin/auth` stateless JWT verification (`verifyIdToken`) and attached sliding-window rate limiters keyed by verified user UID before any handler logic runs.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated `POST /api/translate` enters Express middleware chain | Enters `requireFirebaseAuth` at `server.ts:80` |
| 2 | `req.headers.authorization` check finds missing `Bearer ` prefix (`server.ts:82`) or fails `verifyIdToken(token)` (`server.ts:92`) | Responds `HTTP 401` (`Authentication required.`) |
| 3 | Authenticated burst exceeding quota hits `createRateLimiter` (`server.ts:108`) | Responds `HTTP 429` with `Retry-After` header before touching AI SDK |

#### Conclusion
**Fix Verified** - Unauthenticated or abusive callers cannot invoke server AI endpoints or consume API quota.

---

### Unsafe URL Schemes & SVG Image Injection (`javascript:`, `data:image/svg+xml`)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe Link / Media Scheme Injection |
| Impact | High |
| Affected File | `src/lib/urlSafety.ts:10`, `firestore.rules:60`, `src/components/ChatViewport.tsx:338` |
| Test Scenario | Inputting `javascript:alert(1)` as a URL or `data:image/svg+xml;base64,...` as an avatar, cover, or encrypted image payload |

#### How It Was Fixed
Added dual client + database defenses: `sanitizeSafeExternalUrl` strictly enforces `http:`/`https:`, `sanitizeSafeImageSrc` admits only `http(s)` URLs or raster JPEG/PNG/WebP/GIF base64 data URLs, `decodeImageFile` rejects `.svg` / `image/svg+xml`, and deployed Firestore rules enforce `isSafeHttpUrl` and `isSafeRasterDataUrl`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `javascript:alert(1)` or `data:image/svg+xml;base64,...` enters URL or image pipeline | Checked by `sanitizeSafeExternalUrl` (`src/lib/urlSafety.ts:10`) or `sanitizeSafeImageSrc` (`src/lib/urlSafety.ts:29`) |
| 2 | Protocol/MIME validation rejects non-HTTP(S) links and non-raster data URLs; smoke test suite (`npm test`) asserts `null` return for both payloads | Returns `null`; UI omits `<a href>` / `<img src>` |
| 3 | Direct Firestore write bypassing the client hits `isSafeHttpUrl` / `isSafeRasterDataUrl` (`firestore.rules:60-77`) | Rejected at Firestore database layer (`PERMISSION_DENIED`) |

#### Conclusion
**Fix Verified** - Executable URL schemes and SVG script payloads are blocked in both the client UI and deployed Firestore rules.

---

### Disappearing Messages Exposure & Shared-Device Persistence

#### Summary
| Field | Value |
|---|---|
| Issue Type | Residual Decrypted Content & Key Persistence |
| Impact | Medium |
| Affected File | `src/App.tsx:523`, `src/App.tsx:1672`, `src/lib/urlSafety.ts:69` |
| Test Scenario | Sending a message in a room with a `300s` disappearing timer, switching tabs, or signing out on a shared computer |

#### How It Was Fixed
Rooms with `disappearingTimerSec > 0` tag outgoing encrypted messages with `expiresAtMs`, redact chat list preview ciphertexts to `'Disappearing message'`, hide and delete expired messages once `expiresAtMs <= expiryNowMs`, overlay a frosted Privacy Screen Shield on `visibilitychange`, and wipe keys/caches/IndexedDB stores via `scrubLocalDeviceData`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | User switches browser tab (`document.visibilityState === 'hidden'`) | Privacy shield state activates at `src/App.tsx:530` |
| 2 | Full-screen `backdrop-blur-2xl` shield covers unlocked message viewport (`src/App.tsx:2975`); optional `lockOnTabSwitch` triggers `setIsLocked(true)` on return | Screen previews hide chat contents immediately |
| 3 | Message reaches `expiresAtMs <= expiryNowMs` (`src/App.tsx:1686`) | Excluded from `visibleMessages` and purged via `deleteEncryptedMessage` + media chunk cache eviction |
| 4 | User triggers "Sign out & wipe all keys & local data" (`src/App.tsx:1964`) | Deletes `clearline_keystore_v1`, `clearline_outbox_v1`, `clearline_media_drafts_v1`, `localStorage`, and in-memory keys before `signOut` |

#### Conclusion
**Fix Verified** - Expired messages, inactive browser tab previews, and shared-device key material are scrubbed automatically and on demand.
