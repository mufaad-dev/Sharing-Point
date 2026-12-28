# Sharing Point

A temporary room for passing messages, voice messages, code and files between people. Rooms delete themselves after 30 minutes. Files leave the server after 5, or as soon as everyone in the room has them, and voice messages after 10. Phones and computers can install the site as an app.

You host it yourself, under your own name, logo, colors and domain. An admin panel shows the open rooms and holds every setting.

Next.js 16, Socket.IO 4, Prisma 7, SQLite, Tailwind 4.

## Install

You need a Linux server with [Docker](https://docs.docker.com/engine/install/).

```bash
git clone https://github.com/mufaad-dev/Sharing-Point.git
cd Sharing-Point
docker compose up -d
```

Open `http://YOUR-SERVER-IP:4442`. The setup asks for a name, a logo, two descriptions, your domain, your reCAPTCHA keys (you can skip those), and an admin email and password. Until it's finished, nothing else works. Do it right after starting: whoever opens the page first becomes the admin.

Then open the admin panel at `http://YOUR-SERVER-IP:4442/admin` and go to **Domain**. It gives you one command to run on the server, which puts nginx or Apache in front of the app and gets a free SSL certificate. The same page checks that it all works.

If the server has a firewall, open port 4442 (`sudo ufw allow 4442/tcp`).

**Docker Desktop on Windows or Mac:** use `docker compose -f docker-compose.desktop.yml up -d`, then open `http://localhost:4442`. Enter `localhost` as the domain to try it on your own computer.

## Who can open what

| Address | What opens |
| --- | --- |
| `https://your-domain` | The site |
| `https://your-domain/admin` | The admin panel, over HTTPS |
| `http://server-ip:4442/admin` | The admin panel |
| `http://server-ip:4442` | Nothing. A page says the site is only on its domain |

The admin panel can change both `admin` and `4442`.

To keep strangers out altogether, lock the site under **Sharing > Site password**. Every page, room, shared link, file and live chat then needs the password. The admin panel keeps its own sign-in. A browser that entered the password stays in for 7 days, or until you change it.

The table goes by the address the browser asks for, so it keeps visitors on the domain. It doesn't replace a firewall. To close the port to the outside as well, once the domain works, block it there and use the panel through the domain.

## Admin panel

- **Rooms:** every open room, live. Who is connected, from which device and IP address, the chat, the voice messages and the files. Remove a person, delete a file or a voice message, renew or delete a room.
- **Appearance:** name, logo, texts, two colors that set the whole dark and light theme, and which theme comes first.
- **Domain:** the domain, a check of everything between it and the app, the setup script, the nginx or Apache file, and the port.
- **Sharing:** how long rooms, files and voice messages last, size limits, a password for the whole site, reCAPTCHA keys, and the cron line.
- **Account:** admin email, password, and the address of the panel itself.

Someone who is removed can't come back with the same browser. They could with another one if they still have the link, so delete the room if that matters.

## Your data

Everything is in two folders next to `docker-compose.yml`:

| Folder | Holds |
| --- | --- |
| `data` | The database with all settings, and the logo |
| `attachments` | Shared files and voice messages, until their time is up |

`docker compose down`, updates and rebuilds don't touch them. To back up the site, stop the app and copy `data`.

## Everyday commands

```bash
docker compose logs -f                                         # what it's doing
git pull && docker compose up -d --build                       # update
docker compose exec app node bin/manage.mjs show               # domain, port and admin address
docker compose exec app node bin/manage.mjs reset-password     # forgot the password
```

If the app can't start because its port is taken, move it with `docker compose run --rm app node bin/manage.mjs set-port 4500`, then run `docker compose up -d`. Before the setup is finished, set `APP_PORT` in a `.env` file instead.

## Domain and SSL certificate

**Verify domain** in the admin panel checks four things: the DNS record, whether the domain opens this app, the SSL certificate (there is one, browsers trust it, it's for the right name, and it isn't about to end), and whether `http://` goes on to `https://`. Next to anything that's wrong is a button that shows how to set it up.

For the certificate that is a script made for your domain, port and web server. It runs on Ubuntu and Debian and asks before it starts. It then:

1. checks that the app answers and that the domain has a DNS record;
2. installs nginx or Apache if missing, writes the file for your domain, and puts the old one back if the web server doesn't accept it;
3. gets a free certificate from Let's Encrypt with certbot, and sends `http://` on to `https://`;
4. tests that the certificate will renew by itself.

You can run it again at any time, for example after changing the port. The page also lists the commands for doing it by hand. Ports 80 and 443 have to be open to the internet.

## Before going live

1. **HTTPS.** Press **Verify now** on the Domain page. All four checks should be green. Browsers only allow the microphone and installing the app over HTTPS.
2. **reCAPTCHA.** Without your own keys, the app uses Google's public test keys, which approve everyone. [Create a key](https://www.google.com/recaptcha/admin/create) of the type Challenge (v2) with the "I'm not a robot" checkbox, add your domain to it, and enter the site key and the secret key in the setup or under Sharing. In the Google Cloud console, the secret is called the "legacy secret key".
3. **One copy.** Live updates are held in memory and files are on local disk, so run a single container. Serverless hosts like Vercel won't work.

## How a file gets deleted

1. The upload streams to `attachments` while the server computes its SHA-256. The 5 minutes start when it has fully arrived.
2. The receiver's browser downloads it, stores it in the browser (IndexedDB), reads it back and hashes the stored copy.
3. It sends that hash to the server. If it matches, that person counts as having the file. Once everyone in the room except the sender has it, the file is deleted straight away. Otherwise it stays until its 5 minutes are up.
4. The browser also saves the file to the Downloads folder.

From then on the card in the chat opens the copy on that device. Browsers don't let a website open files inside the Downloads folder, which is why there is a second copy in the browser. It is cleared when the room closes. The one in Downloads stays.

The sender sees who has the file and who it is still waiting for. Someone who closed the page still counts, because they can come back, so in that case the file stays for the full 5 minutes. Someone an admin removed doesn't count. Neither does an admin who downloads a file from the panel. The rule is `removeReceivedFiles` in `src/server/files.ts`.

## Voice messages

The microphone next to the message box records up to 3 minutes. The recorder stops by itself at that point, and the server measures every recording and refuses longer ones. People can listen before they send.

A voice message is deleted from the server 10 minutes after it was sent, whether someone played it or not. Until then everyone in the room can play it as often as they like. Afterwards the chat shows a line that says it expired. If the room closes first, it goes with the room. The time is a setting on the Sharing page, and an admin can delete a single one earlier.

Browsers record in the format they know: AAC in Safari and most versions of Chrome and Edge, Opus in Firefox. Current browsers play both. iPhones older than iOS 18.4 may not play Opus, and then offer to save the recording instead.

A full 3 minutes takes about 1.4 MB. It counts toward the size limit of the room.

## Installing it as an app

Over HTTPS, phones and computers can add the site to the home screen or the app list. It then opens in its own window, under your name, with your logo on your background color.

- **Android, Windows, Mac and Linux with Chrome or Edge:** the **Install app** button at the top of the home page.
- **iPhone and iPad:** the same button shows the steps, because only the Share menu can do it there.

There is nothing to set up. Name, colors and icon come from the Appearance page. If your logo was uploaded before this was added, upload it there once more, so the icon is made from it in full quality. The installed app needs a connection. Without one it shows a page that says so, and nothing from a room is ever kept for offline use.

## Updates

After `git pull && docker compose up -d --build`, everyone gets the new version by themselves. An installed app or a browser tab that is still open notices it when it comes to the front, when its live connection returns, or within a minute. It then shows an "Updating" window with your logo and name, fetches the new version, and comes back to the same page.

Nobody loses anything they were doing:

- It waits until a recording is sent or deleted, a file has finished, a voice message has played, and 10 seconds have passed since the last key.
- A half-written message is back in the message box afterwards.
- The admin panel never loads again by itself, because there may be settings that aren't saved. Reload it after an update.

Someone who opens the app during the seconds in which the server restarts sees a page that says so and goes on by itself. The app only counts a new build as a new version, so a plain restart changes nothing.

An app or tab that was already open before you installed the first version with this feature doesn't know about it yet. Close and open it once.

## How a room gets deleted

Deleting the room row cascades to messages, people, and the records of files and voice messages, and its folder on disk goes with it. SQLite runs with `secure_delete`, so deleted text is overwritten rather than left in the database file. Open screens are told at the same moment and drop the chat.

The app checks for expired rooms, files and voice messages every 5 seconds. The cron URLs are a second safety net, and the Sharing page has the line for your crontab:

| URL | What it does |
| --- | --- |
| `/api/cron/files` | Deletes files and voice messages past their time |
| `/api/cron/rooms` | Deletes expired rooms with their chat, voice messages, people and files |
| `/api/cron/all` | Both, plus any stray files left on disk by a crash |

## Live connection

Chat, presence, renewals and the admin panel run over Socket.IO on the same port as the site. It starts with a WebSocket and falls back to plain requests on networks that block those. After a dropped connection or a restart of the app, browsers reconnect by themselves and catch up, and a message sent twice is stored once. Files and voice messages travel over normal HTTP, so they can stream to and from disk.

## Develop

Needs Node 20.19 or newer.

```bash
npm install
npm run dev          # http://localhost:4442, enter localhost as the domain
```

`npm run build && npm start` runs the production version without Docker. Don't use `next start`: `server.mjs` is what adds Socket.IO, the access rules and the port changes.

The database is created and updated when the app starts. After changing `prisma/schema.prisma`, run `npm run db:migrate` to write a new migration.

| Where | What |
| --- | --- |
| `server.mjs` | Opens the ports and hands requests over |
| `src/server/gate.ts` | Who may open what |
| `src/server/site-lock.ts` | The password for the whole site |
| `src/server/realtime.ts` | Socket.IO |
| `src/components/room/use-visible-area.ts` | Fits the chat above a phone's keyboard |
| `src/components/app-update.tsx` | Brings open pages and apps to the newest version |
| `src/lib/recorder.ts` | Records voice messages in the browser |
| `src/server/recording.ts` | Measures them on the server |
| `src/server/app-icon.tsx` | Draws the app icons |
| `src/lib/proxy-config.ts` | The nginx and Apache files |
| `src/lib/setup-script.ts` | The script that connects the domain and gets the certificate |
| `src/server/domain.ts` | Checks the domain and its certificate |
| `src/lib/theme.ts` | Two colors in, both themes out |
| `src/components/admin` | The admin panel |
| `bin/manage.mjs` | The rescue commands |
