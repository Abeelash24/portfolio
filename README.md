# Abeelash R — Personal Portfolio

A responsive, neon-themed static developer portfolio built with **HTML5, CSS3, and Vanilla JavaScript**.

## Features
- Interactive SVG dragon overlay (`dragon.js`) and HTML5 Canvas particle background (`script.js`)
- Typing animation, scroll-reveal sections, and animated counters
- Resume PDF download (`Abeelash R (1).pdf`)
- Projects showcase (`c6.png`, `c7.png`, `c8.png`) and Certificates gallery (`c1.jpeg`–`c5.jpeg`)
- Responsive layout for desktop and mobile devices

## Local Preview
Open `public/index.html` with any static server, for example:
```bash
npx serve public
```
or with Python:
```bash
python -m http.server 8080 --directory public
```

## Deployment (GitHub → Vercel)
1. Push your repository to GitHub (`main` branch).
2. Import the repository in [Vercel](https://vercel.com/).
3. Vercel automatically reads `vercel.json` (`outputDirectory: "public"`, no build step required) and deploys the static site.
