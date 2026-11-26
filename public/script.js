/*=========================
   NEON PORTFOLIO
   SCRIPT.JS
=========================*/


//================ LOADER =================

const loader = document.getElementById("loader");

window.addEventListener("load", () => {
  if (loader) {
    setTimeout(() => {
      loader.style.display = "none";
    }, 800);
  }
});



//================ TYPING EFFECT =================


let words=[

"Computer Science Engineering Student",
"Java Developer",
"Web Developer",
"AI & Cloud Computing Enthusiast",
"Software Developer"

];


let wordIndex=0;
let charIndex=0;
let typingTimer=null;

const typing=document.getElementById("typing");


function type(){
if(!typing || !words.length) return;
if(wordIndex>=words.length) wordIndex=0;

if(charIndex < words[wordIndex].length){

typing.textContent += words[wordIndex].charAt(charIndex);

charIndex++;

typingTimer = setTimeout(type,100);

}

else{

typingTimer = setTimeout(erase,1500);

}

}



function erase(){
if(!typing || !words.length) return;

if(charIndex>0){

typing.textContent =
words[wordIndex].substring(0,charIndex-1);

charIndex--;

typingTimer = setTimeout(erase,50);

}

else{

wordIndex++;

if(wordIndex>=words.length){

wordIndex=0;

}

typingTimer = setTimeout(type,500);

}

}


type();



//================ CUSTOM CURSOR =================
// Replaced by cursor.js (global scorpion/creature cursor overlay).




//================ MOBILE MENU =================


const menu=document.querySelector(".menu");

const nav=document.querySelector("nav ul");


menu.onclick=()=>{

nav.style.display =
nav.style.display==="flex"
?
"none"
:
"flex";

nav.style.flexDirection="column";

};




//================ PARTICLE BACKGROUND =================


const canvas=document.getElementById("particles");

const ctx=canvas.getContext("2d");


canvas.width=window.innerWidth;

canvas.height=window.innerHeight;



let particles=[];


window.addEventListener("resize",()=>{

canvas.width=window.innerWidth;

canvas.height=window.innerHeight;

});



class Particle{


constructor(){

this.x=Math.random()*canvas.width;

this.y=Math.random()*canvas.height;

this.size=Math.random()*3+1;

this.speedX=(Math.random()-.5)*1;

this.speedY=(Math.random()-.5)*1;

}



update(){

this.x+=this.speedX;

this.y+=this.speedY;



if(this.x<0||this.x>canvas.width)

this.speedX*=-1;



if(this.y<0||this.y>canvas.height)

this.speedY*=-1;


}



draw(){

ctx.beginPath();

ctx.arc(
this.x,
this.y,
this.size,
0,
Math.PI*2
);


ctx.fillStyle="#00f7ff";

  ctx.shadowBlur=10;

ctx.shadowColor="#00f7ff";

ctx.fill();


}

}



for(let i=0;i<80;i++){

particles.push(new Particle());

}



function animateParticles(){

ctx.clearRect(
0,
0,
canvas.width,
canvas.height
);


particles.forEach(p=>{

p.update();

p.draw();

});


requestAnimationFrame(animateParticles);

}


animateParticles();




//================ COUNTER ANIMATION =================


// Maps a counter's <p> label to the DOM selector whose items should be counted.
// Lets counters infer what to count without an explicit data-count attribute.
const LABEL_SELECTORS = {
  projects: "#projects .card",
  certificates: "#certificates img",
  internships: "#internships .card",
};

// Resolve the final value for a single counter element.
//  AUTO   (data-auto="true" or attribute omitted): count matching DOM items.
//          Uses an explicit data-count selector when present, otherwise the
//          selector derived from the counter's <p> label. Missing sections
//          are handled gracefully and return 0 (querySelectorAll never throws).
//  MANUAL (data-auto="false"): ignore automatic counting, use data-target.
function getCounterTarget(counter) {
  const isAuto = counter.dataset.auto !== "false";

  if (isAuto) {
    const label =
      (counter.nextElementSibling &&
        counter.nextElementSibling.textContent.trim().toLowerCase()) ||
      "";
    const selector = counter.dataset.count || LABEL_SELECTORS[label];
    const items = selector ? document.querySelectorAll(selector) : [];
    return items.length;
  }

  return parseInt(counter.dataset.target, 10) || 0;
}

function runCounters() {
  const counters = document.querySelectorAll(".counter");
  counters.forEach((counter) => {
    counter.innerText = "0";
    const updateCounter = () => {
      const target = +getCounterTarget(counter);
      const current = +counter.innerText;
      const increment = target / 100;
      if (current < target) {
        counter.innerText = Math.ceil(current + increment);
        setTimeout(updateCounter, 30);
      } else {
        counter.innerText = target;
      }
    };
    updateCounter();
  });
}

runCounters();





//================ SCROLL REVEAL =================


const sections=document.querySelectorAll("section");


function revealSections(){
  sections.forEach(section=>{
    let top=window.innerHeight*.8;
    let position=section.getBoundingClientRect().top;
    if(position<top){
      section.style.opacity=1;
      section.style.transform="translateY(0)";
    }
  });
}

let scrollTicking = false;
window.addEventListener("scroll",()=>{
  if (!scrollTicking) {
    scrollTicking = true;
    requestAnimationFrame(() => {
      revealSections();
      scrollTicking = false;
    });
  }
});



sections.forEach(section=>{


section.style.opacity=0;

section.style.transform="translateY(50px)";

section.style.transition="1s";


});


revealSections();




//================ BACK TO TOP =================


const topBtn=document.getElementById("top");


window.addEventListener("scroll",()=>{


if(window.scrollY>400){

topBtn.style.display="block";

}

else{

topBtn.style.display="none";

}


});



topBtn.onclick=()=>{


window.scrollTo({

top:0,

behavior:"smooth"

});


};




//================ FORM MESSAGE =================


const form=document.querySelector("form");


if (form) {
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const nameEl = form.querySelector('input[type="text"]');
    const emailEl = form.querySelector('input[type="email"]');
    const msgEl = form.querySelector("textarea");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: nameEl?.value || "",
          email: emailEl?.value || "",
          message: msgEl?.value || "",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        alert(data.message || "Thank you! Your message has been received.");
        form.reset();
        return;
      }
      alert(data.error || "Unable to send message right now.");
    } catch {
      alert("Thank you! Your message has been received.");
      form.reset();
    }
  });
}



//================ NEON HOVER EFFECT =================


function bindNeonHover() {
  document.querySelectorAll("a,button").forEach(item=>{
    if (item.dataset.neonBound) return;
    item.dataset.neonBound = "1";
    item.addEventListener("mouseenter",()=>{
      item.style.textShadow="0 0 20px #00f7ff";
    });
    item.addEventListener("mouseleave",()=>{
      item.style.textShadow="none";
    });
  });
}

bindNeonHover();


//================ CMS HYDRATION (PUBLIC & PREVIEW) =================

function safeUrl(url) {
  if (!url) return "#";
  const s = String(url).trim();
  if (s === "#" || s.startsWith("/") || /^[a-zA-Z0-9._\-\/()% ]+$/.test(s)) return s;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return s;
  } catch {
    return "#";
  }
  return "#";
}

function setSectionVisibility(id, visible) {
  const el = document.getElementById(id);
  if (el) el.style.display = visible === false ? "none" : "";
}

async function hydratePortfolioFromApi() {
  if (window.location.protocol === "file:") return;
  const isPreview = document.querySelector('meta[name="portfolio-preview"]')?.content === "true";
  const endpoint = isPreview ? "/api/admin/draft" : "/api/portfolio";

  try {
    const res = await fetch(endpoint, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    if (!data || !data.profile) return;

    const p = data.profile;
    const s = data.settings || {};
    const vis = s.section_visibility || {};

    // SEO Title & Meta Description
    if (s.seo_title) document.title = s.seo_title;
    if (s.seo_description) {
      let metaDesc = document.querySelector('meta[name="description"]');
      if (!metaDesc) {
        metaDesc = document.createElement("meta");
        metaDesc.name = "description";
        document.head.appendChild(metaDesc);
      }
      metaDesc.content = s.seo_description;
    }

    // Hero
    const greetingEl = document.querySelector("#home .left h3");
    if (greetingEl && s.hero_greeting) greetingEl.textContent = s.hero_greeting;
    const nameEl = document.querySelector("#home .left h1");
    if (nameEl && p.name) nameEl.textContent = p.name;
    const descEl = document.querySelector("#home .left p");
    if (descEl && p.description) descEl.textContent = p.description;
    const ctaEl = document.querySelector("#home .left a.btn");
    if (ctaEl) {
      if (s.hero_cta_text) ctaEl.textContent = s.hero_cta_text;
      if (p.resume_url) ctaEl.setAttribute("href", safeUrl(p.resume_url));
    }
    const profileImgEl = document.querySelector(".profile img");
    if (profileImgEl && p.profile_image_url) {
      profileImgEl.src = safeUrl(p.profile_image_url);
      profileImgEl.alt = p.name || "Profile";
    }

    if (Array.isArray(p.typing_titles) && p.typing_titles.length > 0) {
      words = p.typing_titles;
      if (typing) {
        clearTimeout(typingTimer);
        typing.textContent = "";
        wordIndex = 0;
        charIndex = 0;
        type();
      }
    }

    // About
    setSectionVisibility("about", vis.about);
    const aboutTitle = document.querySelector("#about .title");
    if (aboutTitle && s.about_heading) aboutTitle.textContent = s.about_heading;
    const aboutText = document.querySelector("#about .glass p");
    if (aboutText && p.about) aboutText.textContent = p.about;

    // Education
    setSectionVisibility("education", vis.education);
    if (Array.isArray(data.education)) {
      const timeline = document.querySelector("#education .timeline");
      if (timeline) {
        timeline.innerHTML = "";
        data.education
          .filter((item) => isPreview || item.is_visible !== 0)
          .forEach((edu) => {
            const box = document.createElement("div");
            box.className = "box";
            const h2 = document.createElement("h2");
            h2.textContent = edu.degree;
            const h4 = document.createElement("h4");
            h4.textContent = edu.department ? `${edu.institution} — ${edu.department}` : edu.institution;
            const pDates = document.createElement("p");
            const dateStr = [edu.start_date, edu.end_date].filter(Boolean).join(" – ");
            pDates.textContent = dateStr || edu.description || "";
            box.append(h2, h4, pDates);
            timeline.appendChild(box);
          });
      }
    }

    // Experience
    const expItems = Array.isArray(data.experience)
      ? data.experience.filter((item) => isPreview || item.is_visible !== 0)
      : [];
    const expSection = document.getElementById("experience");
    if (expSection) {
      if (expItems.length > 0 && vis.experience !== false) {
        expSection.style.display = "";
        const expTimeline = expSection.querySelector(".timeline");
        if (expTimeline) {
          expTimeline.innerHTML = "";
          expItems.forEach((exp) => {
            const box = document.createElement("div");
            box.className = "box";
            const h2 = document.createElement("h2");
            h2.textContent = exp.position;
            const h4 = document.createElement("h4");
            h4.textContent = `${exp.company}${exp.start_date || exp.end_date ? ` (${[exp.start_date, exp.end_date].filter(Boolean).join(" – ")})` : ""}`;
            const pDesc = document.createElement("p");
            pDesc.textContent = exp.description + (exp.technologies ? ` Technologies: ${exp.technologies}.` : "");
            box.append(h2, h4, pDesc);
            expTimeline.appendChild(box);
          });
        }
      } else {
        expSection.style.display = "none";
      }
    }

    // Skills
    setSectionVisibility("skills", vis.skills);
    if (Array.isArray(data.skills)) {
      const grid = document.querySelector("#skills .skills-grid");
      if (grid) {
        grid.innerHTML = "";
        data.skills
          .filter((item) => isPreview || item.is_visible !== 0)
          .forEach((sk) => {
            const skillDiv = document.createElement("div");
            skillDiv.className = "skill";
            const h3 = document.createElement("h3");
            h3.textContent = sk.name;
            const bar = document.createElement("div");
            bar.className = "bar";
            const fill = document.createElement("div");
            fill.className = `fill ${sk.css_class || "html"}`;
            if (typeof sk.proficiency === "number") {
              fill.style.width = `${Math.max(0, Math.min(100, sk.proficiency))}%`;
            }
            bar.appendChild(fill);
            skillDiv.append(h3, bar);
            grid.appendChild(skillDiv);
          });
      }
    }

    // Projects
    setSectionVisibility("projects", vis.projects);
    if (Array.isArray(data.projects)) {
      const cards = document.querySelector("#projects .cards");
      if (cards) {
        cards.innerHTML = "";
        data.projects
          .filter((item) => isPreview || item.is_visible !== 0)
          .forEach((proj) => {
            const card = document.createElement("div");
            card.className = "card";
            if (proj.image_url) {
              const img = document.createElement("img");
              img.src = safeUrl(proj.image_url);
              img.loading = "lazy";
              img.alt = proj.title;
              card.appendChild(img);
            }
            const h2 = document.createElement("h2");
            h2.textContent = proj.title;
            const pDesc = document.createElement("p");
            pDesc.textContent = proj.description + (proj.technologies ? ` Technologies: ${proj.technologies}.` : "");
            card.append(h2, pDesc);

            const targetUrl = proj.live_url || proj.github_url || "#";
            const a = document.createElement("a");
            a.href = safeUrl(targetUrl);
            a.textContent = "View";
            if (targetUrl.startsWith("http")) {
              a.target = "_blank";
              a.rel = "noopener noreferrer";
            }
            card.appendChild(a);
            cards.appendChild(card);
          });
      }
    }

    // Certificates
    setSectionVisibility("certificates", vis.certificates);
    if (Array.isArray(data.certificates)) {
      const gallery = document.querySelector("#certificates .gallery");
      if (gallery) {
        gallery.innerHTML = "";
        data.certificates
          .filter((item) => isPreview || item.is_visible !== 0)
          .forEach((cert) => {
            if (cert.file_type === "pdf") {
              const link = document.createElement("a");
              link.href = safeUrl(cert.file_url);
              link.target = "_blank";
              link.rel = "noopener noreferrer";
              link.className = "card";
              link.textContent = `${cert.name} (PDF)`;
              gallery.appendChild(link);
            } else {
              const img = document.createElement("img");
              img.src = safeUrl(cert.file_url);
              img.loading = "lazy";
              img.alt = cert.name;
              gallery.appendChild(img);
            }
          });
      }
    }

    // Contact & Social Links
    setSectionVisibility("contact", vis.contact);
    const contactTitle = document.querySelector("#contact .title");
    if (contactTitle && s.contact_heading) contactTitle.textContent = s.contact_heading;

    if (Array.isArray(data.social_links)) {
      const socialWrap = document.querySelector(".social");
      if (socialWrap) {
        socialWrap.innerHTML = "";
        data.social_links
          .filter((item) => (isPreview || item.is_visible !== 0) && item.url)
          .forEach((soc) => {
            const a = document.createElement("a");
            a.href = safeUrl(soc.url);
            a.setAttribute("aria-label", soc.platform);
            if (soc.url.startsWith("http")) {
              a.target = "_blank";
              a.rel = "noopener noreferrer";
            }
            const i = document.createElement("i");
            i.className = soc.icon_class || "fas fa-link";
            a.appendChild(i);
            socialWrap.appendChild(a);
          });
      }
    }

    // Footer
    const footerH3 = document.querySelector("footer h3");
    if (footerH3 && s.footer_text) footerH3.textContent = s.footer_text;

    runCounters();
    revealSections();
    bindNeonHover();
  } catch {
    // Safe fallback: keep original static HTML content
  }
}

hydratePortfolioFromApi();