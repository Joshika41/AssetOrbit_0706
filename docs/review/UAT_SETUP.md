# AssetOrbit local user acceptance testing

Use **[UAT signup](http://localhost:8081/signup)** for your own records. The existing [demo](http://localhost:8080) has separate accounts and disposable data. Check the port before entering anything. If you prefer, bookmark [UAT login](http://localhost:8081/login).

## First session

1. The first session is already running. Start at **Sign up**, enter a name, a test email and a unique password, then sign in. Save the password privately because recovery email is unavailable.
2. Open [Organization](http://localhost:8081/organizations) and choose **Create Organization**. Choose a unique name and short identifier such as `my-uat-plant`. You become that organization's administrator.
3. Create a site, two departments and your first assets. Use fictional data and harmless sample files. Register other test accounts separately before adding them under **Members & Roles**.
4. Keep this setup for manual testing. Never point automated database tests or the disposable demo runner at it.

## Everyday Windows commands

Open PowerShell as your usual Windows user. Run the following from the project folder.

```powershell
Set-Location D:\AssetOrbit
.\uat.cmd start
```

Wait for **Ready** or **Already running**, then visit [AssetOrbit UAT](http://localhost:8081). The terminal can close. Starting again leaves your data in place. After a computer restart, use the same command. The site does not start automatically.

| Task | PowerShell command |
| --- | --- |
| Check whether UAT is running | ` .\uat.cmd status ` |
| Stop UAT after saving changes and closing UAT tabs | ` .\uat.cmd stop ` |
| Start again | ` .\uat.cmd start ` |
| Rebuild the website after approved application updates | Stop first, then run ` .\uat.cmd start --rebuild ` |

Stopping UAT leaves the demo alone. Wait for the stop confirmation before shutting down Windows. If a port is busy or startup fails, do not delete any folders, edit the database or stop unrelated services. Check status and retain the error message for support.

## Back up your records

Save open forms, finish uploads and close UAT tabs. Run these commands one at a time, waiting for each to succeed.

```powershell
Set-Location D:\AssetOrbit
.\uat.cmd stop
.\uat.cmd backup
.\uat.cmd start
```

Backup briefly starts only the private database while the application stays offline. The command prints a new dated folder under `%LOCALAPPDATA%\AssetOrbit-UAT\backups`. Open that path with **Win + R**. A finished backup contains `database.dump`, `vault` and `complete`. Keep the whole folder together. The backup includes sensitive account information and documents. It is not encrypted by the launcher. Keep a second copy on protected storage if you need protection from disk loss.

## Restore safely

Only restore your own trusted backups. Make a fresh backup first. Stop UAT. Use the actual folder name in place of the example below. If restoring from protected storage, copy the entire dated folder back under the backups folder first.

```powershell
.\uat.cmd restore uat-20260101-120000
```

This creates a **separate copy** and checks the database and referenced document files. The original stays selected. If you just wanted a restore check, start UAT as usual. The check copy occupies disk space.

To explicitly switch to the backed-up records, keep UAT stopped and run the following with the correct folder name.

```powershell
.\uat.cmd restore uat-20260101-120000 --activate
.\uat.cmd start
```

This creates another fresh copy, then selects it only after successful restoration. The previous instance stays on disk. Record the previous instance name. Sign in again with the account and password from that backup. Changes after the backup are not in the restored copy. You can return to those records by restoring the fresh pre-switch backup using the same process. Do not manually delete or rearrange instance folders.

## Isolation and maintenance notes

- This installation uses the Windows user's private `%LOCALAPPDATA%\AssetOrbit-UAT` folder, outside Git. Keep the complete folder private. It holds the PostgreSQL 17 runtime, active instance selection, private authentication settings, database files, uploads, compiled website and backups. Ordinary restarts reuse the same secrets. Restored copies receive independent secrets.
- UAT uses localhost port 8081, an API on 127.0.0.1 port 8004 and database `assetorbit_uat` on 127.0.0.1 port 55481. Browser sessions are separated by origin. The UAT API rejects requests from the demo origin. The demo remains on 8080 and 8003.
- The launcher ignores inherited service settings, uses an isolated working directory and builds without project environment files. It checks the actual PostgreSQL host, port, data directory and database name before applying the existing migrations. No remote database or storage fallback is configured. There is no seeded user, organization or equipment.
- This is a local Windows setup for this computer. It uses the existing project virtual environment, Node and frontend dependencies, an existing PostgreSQL 17 server runtime copied to the private runtime folder, and the installed PostgreSQL 17 backup utilities. The repository alone does not contain the runtime or private data. For a replacement machine, provision a private user-only folder and compatible runtime before using the backups.
- The verification used a controlled stop and restart, not a physical laptop reboot. Both an existing session and a fresh sign-in succeeded. The organization admin membership, asset and exact uploaded document bytes survived. A separate restore reproduced the records and file. Temporary verification data and its copies were removed. Chromium confirmed the UAT API destination and separate demo sign-in state.

## UAT findings register

| Finding | Current behavior |
| --- | --- |
| OrbitBrief eligibility | Only approved synthetic organizations can request OrbitBrief. |
| Rule-based OrbitBrief | The same restriction applies to the fallback in your new organization. |
| PDF reports | A synthetic demonstration label can appear on your own organization's PDF. |
| Password recovery | The email service is not configured. Save your test password. |
| Email verification | Registration does not require verification of the email address. |
| Membership | Register each user first. Administrators add existing accounts by email. There is no invitation email workflow. |

These are existing limitations. The UAT setup does not change product behavior or relax AI privacy restrictions.
