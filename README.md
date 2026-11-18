# QuickCheck Employee Portal

Employee sign-in, profile details, mobile attendance, and payslip viewing using the supplied QuickCheck APIs. The upstream authentication token is kept in an encrypted HttpOnly session cookie; the application does not persist employee or attendance records in a database.

## Configuration

Configure `.env.local` using `.env.example`:

- `QUICKCHECK_BASE_URL`: existing QuickCheck server base URL.
- `QUICKCHECK_PROTECTION_BYPASS`: optional server-side Vercel Deployment Protection automation bypass secret when the configured QuickCheck host is protected. The legacy name `VERCEL_PROTECTION_BYPASS` is also accepted.
- `SESSION_SECRET`: at least 32 characters; used to encrypt the session cookie.
- `PORTAL_ACCESS_PASSWORD`: shared first-screen portal password. The current requested value is `24762`; configure it in Vercel instead of relying on the server fallback.

For a deployed environment, set `SESSION_SECRET` in the hosting provider's environment settings for the Production deployment (and Preview if required), then redeploy. This secret is required both for the portal access cookie and employee session encryption; it must not be empty or hard-coded in source. If the access screen reports that portal access is not configured, this deployment variable is missing or shorter than 32 characters.

## Connected endpoints

- `POST /api/Employee/Login` and `POST /api/Employee/Logout`
- `POST /api/Employee/getProfile`
- `POST /api/Employee/getAttendanceLocations` to list the authenticated employee’s branches; attendance uses the selected branch’s server-resolved coordinates.
- `POST /api/AttendanceData/insertCheckInOutMobile` (`checkType` `0` check-in; `1` check-out)
- `POST /api/EmployeeAttendance/getMyDailyAttendance` for the selected month, from its first day through its last day; past months are selectable and the current month refreshes after a successful check-in/out.
- `POST /api/PayrollSalary/getEmployeePayrollPeriods`
- `GET /api/PayrollSalary/getPayslipJS?PeriodId=…&EmployeeIds=…`

The employee portal provides separate dashboard, attendance, payroll, payslip, and full-profile pages. Employees select from their QuickCheck-assigned branches for check-in/out; the server resolves and validates the selected branch coordinates. Check-in and check-out use the mobile attendance endpoint with `checkType` `0` and `1`, respectively. Attendance history supports the current and previous months, displays today’s check-in/check-out when returned by QuickCheck, and counts present/absent/late statuses by unique returned attendance date. Missing dates are not inferred as absences. Pay-cut days are counted only when QuickCheck supplies an explicit pay-cut/deduction field; absences are not treated as confirmed deductions. The official payslip and company policy determine actual payroll deductions. The Next.js API handlers proxy requests server-side and do not expose the QuickCheck token to browser code. Payroll prefers the current-month period when returned by QuickCheck and keeps previous periods selectable. Attendance session state is encrypted in the server-issued HttpOnly cookie and is not shared across devices.

The portal access screen issues a signed HttpOnly browser-session cookie. Successful employee logins are retained temporarily in process memory and are visible only to the server-authorized `asifaman0939@gmail.com` account. This audit is intentionally database-free and can reset on a Vercel cold start, redeployment, or when traffic reaches another server instance; it is not a durable or complete production audit log.
