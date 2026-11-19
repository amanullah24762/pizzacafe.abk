# QuickCheck Employee Portal

Employee sign-in, profile details, mobile attendance, payslip viewing, and temporary centralized login activity using the supplied QuickCheck APIs. The upstream authentication token is kept in an encrypted HttpOnly session cookie; login activity is stored separately in Upstash Redis and automatically expires after 24 hours.

## Configuration

Configure `.env.local` using `.env.example`:

- `QUICKCHECK_BASE_URL`: existing QuickCheck server base URL.
- `SESSION_SECRET`: at least 32 characters; used to encrypt the session cookie.
- `PORTAL_ACCESS_PASSWORD`: shared first-screen portal password. Keep it configured on your hosting server and never expose it to browser code.
- `PRIVATE_FEATURES_PASSWORD`: server-only password for Login Activity and the authorized owner's personal payslip. Set it in Vercel's environment settings for each required deployment environment; never commit its value or expose it to browser code. The private unlock expires after 15 minutes.
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`: server-only credentials supplied by the Vercel Upstash Redis integration for centralized login activity. Never add a `NEXT_PUBLIC_` prefix.

For a deployed environment, set `SESSION_SECRET` in the hosting provider's environment settings for the Production deployment (and Preview if required), then redeploy. This secret is required both for the portal access cookie and employee session encryption; it must not be empty or hard-coded in source. If the access screen reports that portal access is not configured, this deployment variable is missing or shorter than 32 characters.

Set `PRIVATE_FEATURES_PASSWORD` directly in Vercel's server environment settings (Production and any other environments you use), then redeploy. Do not put its value in source control, a `NEXT_PUBLIC_` variable, or browser storage.

## Connected endpoints

- `POST /api/Employee/Login` and `POST /api/Employee/Logout`
- `POST /api/Employee/getProfile`
- `POST /api/Employee/getAttendanceLocations` to list the authenticated employee’s branches; attendance uses the selected branch’s server-resolved coordinates.
- `POST /api/AttendanceData/insertCheckInOutMobile` (`checkType` `0` check-in; `1` check-out)
- `POST /api/EmployeeAttendance/getMyDailyAttendance` for the selected month, from its first day through its last day; past months are selectable and the current month refreshes after a successful check-in/out.
- `POST /api/PayrollSalary/getEmployeePayrollPeriods`
- `GET /api/PayrollSalary/getPayslipJS?PeriodId=…&EmployeeIds=…`

The employee portal provides separate dashboard, attendance, payroll, payslip, and full-profile pages. Employees select from their QuickCheck-assigned branches for check-in/out; the server resolves and validates the selected branch coordinates. Check-in and check-out use the mobile attendance endpoint with `checkType` `0` and `1`, respectively. Attendance history supports the current and previous months, displays today’s check-in/check-out when returned by QuickCheck, and counts present/absent/late statuses by unique returned attendance date. Missing dates are not inferred as absences. Pay-cut days are counted only when QuickCheck supplies an explicit pay-cut/deduction field; absences are not treated as confirmed deductions. The official payslip and company policy determine actual payroll deductions. The Next.js API handlers proxy requests server-side and do not expose the QuickCheck token to browser code. Payroll prefers the current-month period when returned by QuickCheck and keeps previous periods selectable. Attendance session state is encrypted in the server-issued HttpOnly cookie and is not shared across devices.

The portal access screen issues a signed HttpOnly cookie that expires after one hour. Active pages verify that access periodically and return to the password screen after expiration. Successful QuickCheck logins are recorded server-side in Upstash Redis as the employee email and login timestamp; neither passwords nor JWTs are stored in login activity. Redis applies a 24-hour TTL to each event, and reads additionally filter records to the last 24 hours. Login Activity appears inside the existing dashboard only for the account `asifaman0939@gmail.com`; its API independently verifies the authenticated server session and exact authorized email on each request. Connect the Vercel Upstash Redis integration and configure `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for each required deployment environment. Manual attendance for another employee is not enabled because the current QuickCheck attendance endpoint only accepts the authenticated employee's token; add it only after receiving QuickCheck's official admin API contract.  


   
