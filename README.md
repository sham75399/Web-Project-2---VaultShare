# VaultShare

VaultShare is a local personal file-vault demo built with vanilla JavaScript, Node.js, and SQLite. It supports account-based access, AES-256-GCM file encryption, and password-protected, time-limited sharing links.

## Features

- User registration and sign-in
- Passwords hashed with salted scrypt
- Files encrypted at rest with AES-256-GCM
- PDF, TXT, PNG, JPEG, and JPG uploads up to 10 MB
- Share links that expire after 1 hour, 24 hours, or 7 days
- Optional passwords for share links
- Download, revoke, and permanently delete file controls
- Eight-hour in-memory login sessions

## Requirements

- Node.js 24
- npm

Node.js 24's built-in SQLite module is used, so no database package or `npm install` is required.

## Run Locally

Extract or clone the project, open a terminal in the folder containing `package.json`, and run:

```powershell
npm run dev
```

Then open:

```text
http://127.0.0.1:3000
```

To stop the server, press `Ctrl+C`.

You can also start the server with:

```powershell
npm start
```

Set a different local port when needed:

```powershell
$env:PORT="3001"
npm start
```

## Quick Demo

1. Create an account using a test email and a password of at least eight characters.
2. Upload a small TXT, PDF, PNG, or JPEG file.
3. Select **Share** and choose 1 hour, 24 hours, or 7 days.
4. Optionally set a password for the share link.
5. Open the link on the same machine, in another browser or a private window.
6. Download the file, then revoke or delete it from the owner view.

Revoking a link prevents future downloads, but it cannot remove any copy that was downloaded earlier. Creating a new link replaces the previous link for that file.

## Data Storage

Runtime data is stored under `data/`:

- `data/vault.db` contains the SQLite database.
- `data/key` contains the 32-byte AES encryption key.

Keep the `data/` directory private and excluded from source control. Losing `data/key` makes previously encrypted files unreadable. Account names and file metadata are stored as plaintext.

## Security and Limitations

VaultShare is intended only for a local classroom or demonstration environment.

- It has no HTTPS when run directly with Node.js.
- It should not be exposed to the public internet.
- Session data is stored in memory and is lost when the server restarts.
- Sessions expire after eight hours.
- There is no email verification or password recovery.
- There is no malware scanning or production-grade abuse protection.
- File checks are basic signature and format checks.
- Use sample data only.

Do not use VaultShare for sensitive or production data.
