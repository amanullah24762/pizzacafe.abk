# QuickCheck Employee Portal

Employee sign-in, profile details, mobile attendance, and payslip viewing using the supplied QuickCheck APIs. The upstream authentication token is kept in an encrypted HttpOnly session cookie; the application does not persist employee or attendance records in a database.

## Configuration

Configure `.env.local` using `.env.example`:

- `QUICKCHECK_BASE_URL`: existing QuickCheck server base URL.
- `SESSION_SECRET`: at least 32 characters; used to encrypt the session cookie.
- `PORTAL_ACCESS_PASSWORD`: shared first-screen portal password. Keep it configured on your hosting server and never expose it to browser code.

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

The portal access screen issues a signed HttpOnly cookie that expires after one hour. Active pages verify that access periodically and return to the password screen after expiration. Login tracking and its authorized employee list are stored only in the administrator's browser local storage; login records are pruned after 24 hours when the tracking section is opened or refreshed. Browser storage is device-local, editable by that browser's user, and is not shared with employees logging in on other devices. Successful employee authentication still uses the existing server API, but no login history is written to server memory, files, cookies, or external storage. Manual attendance for another employee is not enabled because the current QuickCheck attendance endpoint only accepts the authenticated employee's token; add it only after receiving QuickCheck's official admin API contract.  


   