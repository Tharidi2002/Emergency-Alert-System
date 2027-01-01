# DMEAS file server guide (SFTPGo)

DMEAS saves photos and videos on a file server, not in the database. We use
**SFTPGo**, which is free, with **FTPS**, which is the encrypted version of FTP.

Follow this guide once on your own Windows laptop. It takes about 15 minutes.

## Read this first

- SFTPGo runs on **your own laptop** as `localhost`. There is no shared file server.
- You will only see photos that were uploaded **from your laptop**. For a photo
  uploaded on another laptop, the app says the file is not available. This is normal.
- Everyone uses the same file server username and password. **Ask Dilshan for them in
  a private message.** They are not in this guide.
- Never put the password, `.env` or the `.key` file on GitHub or in the group chat.

## You need

- Windows 10 or 11, with permission to run programs as administrator
- Git for Windows (the guide uses the `openssl` program that comes with it)
- The DMEAS project already working on your laptop, including `backend/.env`

## Step 1: Get the latest code

In the main project folder, save or commit your own work first. Then run:

```powershell
git fetch origin
git merge origin/dev
cd backend
npm install
```

If Git says **CONFLICT**, stop and ask for help before you continue.

## Step 2: Install SFTPGo

1. Open <https://github.com/drakkan/sftpgo/releases>.
2. Under **Assets** of the latest version, download the file that ends with
   `windows_x86_64.exe`.
3. Run it and keep all the default choices.

SFTPGo now starts by itself every time Windows starts.

## Step 3: Turn on FTPS

1. Open the Start menu and type **PowerShell**.
2. Right-click **Windows PowerShell** and choose **Run as administrator**.
3. Copy this whole block, paste it and press Enter:

```powershell
$cfg = "C:\ProgramData\SFTPGo"
$openssl = "C:\Program Files\Git\usr\bin\openssl.exe"
New-Item -ItemType Directory -Force "$cfg\certs", "$cfg\env.d", "C:\dmeas\files" | Out-Null

# Makes a certificate that works only for localhost
& $openssl req -x509 -newkey rsa:2048 -nodes -days 825 -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" -keyout "$cfg\certs\dmeas-ftps.key" -out "$cfg\certs\dmeas-ftps.crt"

# Turns on FTPS on port 2121, only for this laptop
@"
SFTPGO_FTPD__BINDINGS__0__PORT=2121
SFTPGO_FTPD__BINDINGS__0__ADDRESS=127.0.0.1
SFTPGO_FTPD__BINDINGS__0__TLS_MODE=1
SFTPGO_FTPD__CERTIFICATE_FILE=certs/dmeas-ftps.crt
SFTPGO_FTPD__CERTIFICATE_KEY_FILE=certs/dmeas-ftps.key
SFTPGO_HTTPD__BINDINGS__0__ADDRESS=127.0.0.1
"@ | Set-Content -Encoding ascii "$cfg\env.d\dmeas.env"

# The backend needs a copy of the certificate, but not the .key file
Copy-Item "$cfg\certs\dmeas-ftps.crt" "C:\dmeas\dmeas-ftps.crt"
Restart-Service SFTPGo
```

4. Check that it works:

```powershell
Test-NetConnection localhost -Port 2121
```

The last line should say **TcpTestSucceeded : True**.

Run the big block only once. Running it again makes a new certificate.

## Step 4: Create the accounts

There are two different accounts:

| Account | What it is for | Password |
| --- | --- | --- |
| Admin | You, to open the SFTPGo settings page | Your own choice |
| File user | The DMEAS backend, to save photos | The shared one from Dilshan |

1. Open <http://localhost:8080/web/admin> in your browser.
2. The first time, it asks you to create an administrator. Choose your own username and
   password. If it then shows a page about two-factor authentication, you can skip it.
3. Click **Users**, then **Add**.
4. Fill in:
   - **Username:** the shared username from Dilshan
   - **Password:** the shared password from Dilshan
   - **Root directory:** `C:\dmeas\files`
5. Leave everything else as it is and click **Save**.

## Step 5: Add the settings to the backend

Open `backend/.env` and add these lines at the end. Replace the two values in `< >`:

```env
FTPS_HOST=localhost
FTPS_PORT=2121
FTPS_USER=<username from Dilshan>
FTPS_PASSWORD="<password from Dilshan>"
FTPS_CERT=C:/dmeas/dmeas-ftps.crt
```

Use `/` in the certificate path, not `\`. Save the file, then **restart the backend**,
because it reads `.env` only when it starts.

## Step 6: Test it

1. Start the backend and the frontend, and log in as a civilian.
2. Open **Report an incident**, fill in the form and add a photo.
   Start the name with `TEST`, because everyone shares the same database.
3. Submit the report.
4. Log in as an administrator, open **New reports** and check that the photo shows.

The photo should also be inside `C:\dmeas\files\incidents`.

## Using the file server in your own module

You don't need to write any FTPS code. Import these functions from
`backend/src/services/fileStorage.ts`:

| Function | What it does |
| --- | --- |
| `saveFile(source, filePath)` | Saves a file. It makes the folder if needed |
| `readFile(filePath, destination)` | Reads a file and sends it to the destination |
| `deleteFile(filePath)` | Deletes a file |

Example, for a file in the chat module:

```ts
import { createReadStream } from 'fs';
import { saveFile } from '../../services/fileStorage';

await saveFile(createReadStream(localPath), `chat/${messageId}/photo.jpg`);
```

- Use your own folder name, such as `chat/`. The `incidents/` folder is for Module 1.
- Save only the **file path** in the database, not the photo itself.
- Don't use the user's own file name in the path. Make a safe name in the backend.
- Check the login and the user's role before you send a file to anyone.

## If something goes wrong

| Problem | What to do |
| --- | --- |
| `openssl.exe` is not recognized | Git is installed in another folder. Change the `$openssl` line to that folder |
| `TcpTestSucceeded : False` | Run `Restart-Service SFTPGo` as administrator. If it still fails, read the end of the newest file in `C:\ProgramData\SFTPGo\logs` |
| `localhost:8080` doesn't open | Another program may be using port 8080. Close it, then restart SFTPGo |
| "The FTPS settings are missing from backend/.env" | Check the 5 lines in Step 5, save the file and restart the backend |
| `ECONNREFUSED ...2121` | SFTPGo isn't running. Run `Start-Service SFTPGo` as administrator |
| `530` or "login incorrect" | The username or password in `.env` is different from the file user in Step 4 |
| `self-signed certificate` or "certificate" error | Copy the `.crt` file again: `Copy-Item C:\ProgramData\SFTPGo\certs\dmeas-ftps.crt C:\dmeas\dmeas-ftps.crt` as administrator, then restart the backend |
| `ENOENT ... dmeas-ftps.crt` | The path in `FTPS_CERT` is wrong |
| An older photo doesn't show | It was uploaded from another laptop. This is normal |
