# QuickCheck Employee Portal — Project aur Data-Flow Note

Yeh document maujooda repository ki architecture aur data ke source/destination ko detail mein explain karta hai. Iska focus yeh hai ke kaunsa page/API kis service se data leta hai, kaunsi information kahan store hoti hai, aur kaunsi cheezen abhi supported nahi hain.

## 1. Mukhtasar architecture

```text
Browser (Next.js/React UI)
   │  same-origin requests; employee token browser ko nahi milta
   ▼
Next.js App Router pages + API routes
   │  server session cookie se QuickCheck token leta hai
   ▼
QuickCheck API (QUICKCHECK_BASE_URL)
```

- UI Next.js App Router aur React client components par hai; source pages `app/` mein aur reusable UI `components/` mein hain.
- API handlers `app/api/` mein server par chalte hain. QuickCheck token server-side session mein encrypted hai aur browser JavaScript ko return nahi hota.
- QuickCheck request/response parsing [`lib/quickcheck.ts`](../lib/quickcheck.ts) mein hai.
- Session-cookie encryption/decryption [`lib/session.ts`](../lib/session.ts) mein hai.
- `.env.local` local development settings ke liye hai; `.env.example` variable names ka template hai. Secrets ko frontend bundle ya repository mein rakhna nahi chahiye.

## 2. Pages aur navigation

| Page | Kya dikhata hai | Main data source |
|---|---|---|
| `/access` | Shared portal access screen | Server configuration: `PORTAL_ACCESS_PASSWORD` |
| `/login` | Employee email/password sign-in | Login form; successful response QuickCheck se server-side verify hota hai |
| `/dashboard` | Employee greeting, assigned branch attendance card, links, attendance summary; fixed authorized account ko browser-only Login Tracking section | Session cookie, QuickCheck locations/history, browser `localStorage` |
| `/attendance` | Month selector aur attendance history | QuickCheck daily attendance endpoint via own API proxy |
| `/payroll` | Payroll periods aur payslip links | QuickCheck payroll-period endpoint |
| `/payroll/payslip` | Selected period ki payslip | QuickCheck payslip HTML via server route/iframe |
| `/profile` | Profile summary aur returned profile fields | QuickCheck profile endpoint |

Shared employee navigation [`components/employee-nav.tsx`](../components/employee-nav.tsx) se render hoti hai. Authenticated dashboard [`app/dashboard/page.tsx`](../app/dashboard/page.tsx) par server session check karta hai. Login Tracking section dashboard ke andar hai; separate admin dashboard nahi.

## 3. Access gate, employee login aur session

### Portal access gate

1. Browser `/access` par portal password enter karta hai.
2. Browser `POST /api/access/unlock` ko bhejta hai.
3. [`app/api/access/unlock/route.ts`](../app/api/access/unlock/route.ts) same-origin, rate limit aur password verify karta hai.
4. Success par server `SESSION_SECRET` se signed HttpOnly access cookie deta hai. `SESSION_SECRET` minimum 32 characters ka hona chahiye.
5. Middleware [`middleware.ts`](../middleware.ts) access cookie ke baghair protected pages ko `/access` par bhejta hai.

### Employee login

1. [`components/login-form.tsx`](../components/login-form.tsx) email/password ko same-origin `POST /api/auth/login` par bhejta hai.
2. [`app/api/auth/login/route.ts`](../app/api/auth/login/route.ts) body validate, origin/rate-limit check karta hai.
3. [`lib/quickcheck.ts`](../lib/quickcheck.ts) server se `POST /api/Employee/Login` call karta hai.
4. QuickCheck token successful ho to server token claims se name/employee ID leta hai aur [`lib/session.ts`](../lib/session.ts) encrypted HttpOnly `qc_session` cookie issue karta hai.
5. Browser ko success/redirect milta hai; upstream JWT client ko nahi milta.

Session mein email, name, employee ID, upstream token, CSRF value, aur limited attendance UI state hoti hai. Yeh login-tracking history se alag authentication data hai. Session expiration current implementation mein 8 ghante hai.

## 4. API routes aur data movement

| Apni site ka endpoint | Source/destination | Request ka purpose |
|---|---|---|
| `POST /api/access/unlock` | Browser → Next.js | Portal access password verify; success par signed access cookie |
| `POST /api/auth/login` | Browser → Next.js → QuickCheck `/api/Employee/Login` | Employee authentication; response par encrypted session cookie |
| `POST /api/auth/logout` | Browser → Next.js → QuickCheck logout | Upstream logout aur local session cookie clear |
| `GET /api/attendance/locations` | Browser → Next.js → QuickCheck `/api/Employee/getAttendanceLocations` | Current employee ke assigned branches, mobile attendance policy |
| `POST /api/attendance/check-in` | Browser → Next.js → QuickCheck `/api/AttendanceData/insertCheckInOutMobile` | Selected assigned branch ke coordinates ke saath check-in (`checkType: 0`) ya check-out (`checkType: 1`) |
| `GET /api/attendance/history?month=YYYY-MM` | Browser → Next.js → QuickCheck `/api/EmployeeAttendance/getMyDailyAttendance` | Selected month ke `fromDate`/`toDate` records |
| `GET /api/employee/profile` | Browser → Next.js → QuickCheck `/api/Employee/getProfile` | Authenticated employee ka profile |
| `GET /api/payroll/periods` | Browser → Next.js → QuickCheck `/api/PayrollSalary/getEmployeePayrollPeriods` | Employee ke payroll periods |
| `GET /api/payroll/payslip?periodId=...` | Browser/iframe → Next.js → QuickCheck `/api/PayrollSalary/getPayslipJS` | Selected period aur current employee ID ki HTML payslip |
| `GET /api/login-activity` | Authorized browser → Next.js → Upstash Redis | Pichhle 24 ghanton ke login records; server session aur viewer email verify hote hain |

Protected API calls session-cookie token server se read karte hain. Check-in/check-out mein CSRF aur same-origin verification bhi hai. `getAttendanceLocations` se branch id verify hoti hai, aur coordinates server par selected assigned branch se resolve hote hain; browser arbitrary coordinates bhejne ka source nahi.

## 5. Attendance history mein date/time kaise tayar hota hai

1. [`components/attendance-history.tsx`](../components/attendance-history.tsx) selected month ko apne API route par bhejta hai.
2. [`app/api/attendance/history/route.ts`](../app/api/attendance/history/route.ts) QuickCheck ka raw daily attendance response leta hai.
3. Route raw fields se attendance date, check-in aur check-out values normalize karta hai. Date/time parsing Pakistan timezone (`Asia/Karachi`) ko dhyan mein rakhti hai.
4. Selected month ke records mein se aaj ke baad ki dates filter hoti hain. Is liye aaj tak ka period rehna chahiye, future dates nahi.
5. Record mein scheduled/shift fields ko actual punch na samajhne ke liye check-in/out normalization schedule-like keys aur available flags/times check karti hai.
6. UI records ko date-wise group karke table, summary, aur aaj ke check-in/check-out cards dikhati hai. Absent/day-off records API se milen to rows mein aa sakte hain; missing calendar date ko khud se absent assume nahi kiya jata.

**Important:** final authority QuickCheck ka raw response hai. Agar QuickCheck scheduled start aur actual punch ko same field/key mein bina separate flag ke bhejta hai, to app unko har case mein yaqini taur par distinguish nahi kar sakti. Aise field-name/response example se normalization ko aur precise karna hoga.

## 6. Centralized Login Activity (Upstash Redis)

Login Activity dashboard component [`components/login-audit.tsx`](../components/login-audit.tsx) aur Redis storage helper [`lib/login-activity-store.ts`](../lib/login-activity-store.ts) use karti hai.

1. [`app/api/auth/login/route.ts`](../app/api/auth/login/route.ts) pehle QuickCheck `login()` se credentials verify karta hai. Sirf returned authenticated token ke baad server event save karta hai.
2. Redis event mein sirf normalized employee email aur UTC ISO login timestamp hota hai. Password, JWT, name aur employee ID record mein nahi aate.
3. Har event Redis key ko 24-hour TTL milta hai; API read result ko bhi timestamp ke mutabiq pichhle 24 hours tak filter karti hai. UI timestamp ko `Asia/Karachi` mein date/time ke taur par dikhati hai.
4. [`GET /api/login-activity`](../app/api/login-activity/route.ts) har request par encrypted server session check karta hai. Sirf authenticated `asifaman0939@gmail.com` ko records deta hai; unauthenticated request ko `401` aur doosre employees ko `403` milta hai. API mein write/delete operation nahi hai.
5. Dashboard section isi authorized account ke liye render hota hai; client-side check security boundary nahi. Actual records access server API enforce karti hai.

Vercel project par Upstash Redis integration connect honi chahiye. Is se `UPSTASH_REDIS_REST_URL` aur `UPSTASH_REDIS_REST_TOKEN` server environment variables milte hain; inhein `NEXT_PUBLIC_` prefix na dein. Events centralized Redis mein hain, is liye authorized viewer ko same activity har device/browser par milti hai.

## 7. Payroll aur profile data flow

- Payroll page periods ko server proxy se fetch karta hai. Period ID field ko nested response objects/arrays mein bhi search kiya jata hai, aur ID current period aur har period card mein dikhayi jati hai.
- Payslip HTML server-side QuickCheck request se aata hai; frontend mein selected payslip iframe mein render hoti hai. Payslip page ka **Print / Save as PDF** button browser print dialog kholta hai; wahan “Save as PDF” choose karke PDF download hoti hai. Yeh browser-generated PDF hai, QuickCheck ka alag PDF endpoint nahi. API upstream token expose nahi karti.
- Profile page `/api/employee/profile` se fields leta hai. Profile photo authenticated `/api/employee/profile/image` proxy se load hoti hai (embedded/base64 photo ya QuickCheck server image path); upstream token sirf server request mein use hota hai. Load failure par initials/icon fallback dikhayi jati hai. UI token/password/secret jaise field names display se filter karti hai.

## 8. Security controls

- Upstream JWT aur session encryption key browser JavaScript ko expose nahi kiye jate.
- Access aur employee session cookies HttpOnly hain; production mein secure cookie option enabled hota hai.
- Mutating APIs origin/CSRF validation aur rate limits use karti hain.
- Attendance location membership server-side verify hoti hai.
- Payslip HTML ke response par restrictive sandbox/content-security headers set hote hain.
- `SESSION_SECRET`, `QUICKCHECK_BASE_URL`, aur `PORTAL_ACCESS_PASSWORD` server environment configuration hain; secrets ko public frontend env variables mein na rakhein.

## 9. Abhi is project mein kya nahi hai

- Manual attendance ko kisi **doosre employee** ke liye QuickCheck mein mark karne ka verified admin API contract nahi. Current endpoint authenticated employee token aur mobile check-in/out request hai. Is liye doosre employee ke liye manual attendance implement nahi ki gayi.
- Login Activity sirf last 24 hours ka temporary centralized record set hai; long-term retention ya reporting/export nahi.

Manual attendance ko add karne se pehle QuickCheck ka official admin endpoint, target employee field, authentication model, supported request body, aur successful/error response example chahiye. API contract ke baghair endpoint/parameters invent karna ya employee-token protection bypass karna unsafe hoga.

## 10. Configuration variables

| Variable | Use |
|---|---|
| `QUICKCHECK_BASE_URL` | QuickCheck upstream base URL; server-only |
| `SESSION_SECRET` | Encrypted employee session aur signed portal access cookie; minimum 32 characters |
| `PORTAL_ACCESS_PASSWORD` | Shared portal access gate password; server-only |
| `UPSTASH_REDIS_REST_URL` | Vercel Upstash Redis REST endpoint; server-only |
| `UPSTASH_REDIS_REST_TOKEN` | Vercel Upstash Redis credential; server-only |

Local setup example [`../.env.example`](../.env.example) mein hai. Production secret values sirf hosting ke server environment settings mein rahni chahiye.

## 11. Safely samajhne ke liye primary source files

- QuickCheck request wrappers/schemas: [`lib/quickcheck.ts`](../lib/quickcheck.ts)
- Encrypted session: [`lib/session.ts`](../lib/session.ts)
- Request origin/rate limiting: [`lib/security.ts`](../lib/security.ts)
- Authenticated user login: [`app/api/auth/login/route.ts`](../app/api/auth/login/route.ts)
- Attendance submission: [`app/api/attendance/check-in/route.ts`](../app/api/attendance/check-in/route.ts)
- Attendance history normalization: [`app/api/attendance/history/route.ts`](../app/api/attendance/history/route.ts)
- Browser login storage: [`lib/browser-login-tracking.ts`](../lib/browser-login-tracking.ts)
- Existing dashboard and tracking component: [`components/dashboard-client.tsx`](../components/dashboard-client.tsx), [`components/login-audit.tsx`](../components/login-audit.tsx)
