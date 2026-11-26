-- Migration 0002: Seed initial portfolio data matching existing public site

INSERT OR IGNORE INTO profile (
  id, name, professional_title, typing_titles_json, description, about,
  profile_image_url, resume_url, email, phone, location
) VALUES (
  1,
  'ABEELASH R',
  'Computer Science Engineering Student',
  '["Computer Science Engineering Student","Java Developer","Web Developer","AI & Cloud Computing Enthusiast","Software Developer"]',
  'Computer Science and Engineering student passionate about Software Development, Full Stack Web Development, Artificial Intelligence, Cloud Computing, and Problem Solving. I enjoy building practical projects, learning modern technologies, and continuously improving my programming skills.',
  'I am currently pursuing a Bachelor of Engineering in Computer Science and Engineering at Jai Shriram Engineering College. I have a strong interest in Software Development, Java Programming, Artificial Intelligence, Cloud Computing, and Web Development. I enjoy building responsive websites, solving programming problems, and developing real-world applications. I continuously improve my skills through academic projects, self-learning, online certifications, and hands-on practice.',
  'OIP (2).webp',
  'Abeelash R (1).pdf',
  '',
  '',
  'Tamil Nadu, India'
);

INSERT INTO education (institution, degree, department, start_date, end_date, description, display_order, is_visible)
SELECT 'Jai Shriram Engineering College', 'Bachelor of Engineering', 'Computer Science and Engineering', '2024', '2028 (Expected)', 'Bachelor of Engineering in Computer Science and Engineering.', 1, 1
WHERE NOT EXISTS (SELECT 1 FROM education);

INSERT INTO education (institution, degree, department, start_date, end_date, description, display_order, is_visible)
SELECT 'Jai Shriram Engineering College', 'Computer Science and Engineering', 'Currently in Third Year', '2024', 'Present', 'Focused on Software Development, Java, Web Development, AI, and Cloud Computing.', 2, 1
WHERE (SELECT COUNT(*) FROM education) = 1;

INSERT INTO skills (name, category, proficiency, css_class, display_order, is_visible)
SELECT 'HTML5', 'Frontend', 95, 'html', 1, 1 WHERE NOT EXISTS (SELECT 1 FROM skills);
INSERT INTO skills (name, category, proficiency, css_class, display_order, is_visible)
SELECT 'CSS3', 'Frontend', 90, 'css', 2, 1 WHERE (SELECT COUNT(*) FROM skills) = 1;
INSERT INTO skills (name, category, proficiency, css_class, display_order, is_visible)
SELECT 'JavaScript', 'Frontend', 85, 'js', 3, 1 WHERE (SELECT COUNT(*) FROM skills) = 2;
INSERT INTO skills (name, category, proficiency, css_class, display_order, is_visible)
SELECT 'Java', 'Programming', 80, 'py', 4, 1 WHERE (SELECT COUNT(*) FROM skills) = 3;
INSERT INTO skills (name, category, proficiency, css_class, display_order, is_visible)
SELECT 'Python (Basic)', 'Programming', 95, 'html', 5, 1 WHERE (SELECT COUNT(*) FROM skills) = 4;
INSERT INTO skills (name, category, proficiency, css_class, display_order, is_visible)
SELECT 'SQL', 'Database', 90, 'css', 6, 1 WHERE (SELECT COUNT(*) FROM skills) = 5;
INSERT INTO skills (name, category, proficiency, css_class, display_order, is_visible)
SELECT 'Git', 'Tools', 85, 'js', 7, 1 WHERE (SELECT COUNT(*) FROM skills) = 6;
INSERT INTO skills (name, category, proficiency, css_class, display_order, is_visible)
SELECT 'GitHub', 'Tools', 80, 'py', 8, 1 WHERE (SELECT COUNT(*) FROM skills) = 7;
INSERT INTO skills (name, category, proficiency, css_class, display_order, is_visible)
SELECT 'AWS Basics', 'Cloud', 95, 'html', 9, 1 WHERE (SELECT COUNT(*) FROM skills) = 8;
INSERT INTO skills (name, category, proficiency, css_class, display_order, is_visible)
SELECT 'Data Structures', 'Core CS', 90, 'css', 10, 1 WHERE (SELECT COUNT(*) FROM skills) = 9;
INSERT INTO skills (name, category, proficiency, css_class, display_order, is_visible)
SELECT 'Object-Oriented Programming', 'Core CS', 85, 'js', 11, 1 WHERE (SELECT COUNT(*) FROM skills) = 10;
INSERT INTO skills (name, category, proficiency, css_class, display_order, is_visible)
SELECT 'Database Management Systems', 'Core CS', 80, 'py', 12, 1 WHERE (SELECT COUNT(*) FROM skills) = 11;
INSERT INTO skills (name, category, proficiency, css_class, display_order, is_visible)
SELECT 'Operating Systems', 'Core CS', 95, 'html', 13, 1 WHERE (SELECT COUNT(*) FROM skills) = 12;
INSERT INTO skills (name, category, proficiency, css_class, display_order, is_visible)
SELECT 'Computer Networks', 'Core CS', 90, 'css', 14, 1 WHERE (SELECT COUNT(*) FROM skills) = 13;

INSERT INTO projects (title, description, technologies, image_url, github_url, live_url, is_featured, display_order, is_visible)
SELECT 'Personal Portfolio Website', 'Developed a responsive personal portfolio website using HTML, CSS, and JavaScript to showcase education, skills, projects, certifications, and contact information.', 'HTML, CSS, JavaScript', '', '', '#', 1, 1, 1
WHERE NOT EXISTS (SELECT 1 FROM projects);
INSERT INTO projects (title, description, technologies, image_url, github_url, live_url, is_featured, display_order, is_visible)
SELECT 'ML STUDIO PRO', 'Developed a Machine Learning application that predicts student academic performance using Python, Pandas, Scikit-learn, and Streamlit.', 'Python, Pandas, Scikit-learn, Streamlit', 'c6.png', '', 'https://advanced-ml-training-studio-152692021217.asia-southeast1.run.app', 1, 2, 1
WHERE (SELECT COUNT(*) FROM projects) = 1;
INSERT INTO projects (title, description, technologies, image_url, github_url, live_url, is_featured, display_order, is_visible)
SELECT 'Gatherx', 'Designed platform that enables students to participate in various events of colleges.', 'HTML, CSS, JavaScript', '', '', '#', 0, 3, 1
WHERE (SELECT COUNT(*) FROM projects) = 2;

INSERT INTO certificates (name, issuing_org, issue_date, credential_url, file_url, file_type, display_order, is_visible)
SELECT 'Leading Security Teams for Generative AI', 'Cloud / AI Program', '', '', 'c1.jpeg', 'image', 1, 1 WHERE NOT EXISTS (SELECT 1 FROM certificates);
INSERT INTO certificates (name, issuing_org, issue_date, credential_url, file_url, file_type, display_order, is_visible)
SELECT 'Generative AI Foundations for IT', 'Cloud / AI Program', '', '', 'c2.jpeg', 'image', 2, 1 WHERE (SELECT COUNT(*) FROM certificates) = 1;
INSERT INTO certificates (name, issuing_org, issue_date, credential_url, file_url, file_type, display_order, is_visible)
SELECT 'Advanced Generative AI Techniques for IT', 'Cloud / AI Program', '', '', 'c3.jpeg', 'image', 3, 1 WHERE (SELECT COUNT(*) FROM certificates) = 2;
INSERT INTO certificates (name, issuing_org, issue_date, credential_url, file_url, file_type, display_order, is_visible)
SELECT 'Java Programming Certificate', 'Programming Certification', '', '', 'c4.jpeg', 'image', 4, 1 WHERE (SELECT COUNT(*) FROM certificates) = 3;
INSERT INTO certificates (name, issuing_org, issue_date, credential_url, file_url, file_type, display_order, is_visible)
SELECT 'AWS Cloud Fundamentals', 'AWS', '', '', 'c5.jpeg', 'image', 5, 1 WHERE (SELECT COUNT(*) FROM certificates) = 4;

INSERT INTO social_links (platform, url, icon_class, display_order, is_visible)
SELECT 'GitHub', 'https://github.com/abeelash-gif', 'fab fa-github', 1, 1 WHERE NOT EXISTS (SELECT 1 FROM social_links);
INSERT INTO social_links (platform, url, icon_class, display_order, is_visible)
SELECT 'LinkedIn', 'https://www.linkedin.com/in/abeelash-r-282b66318', 'fab fa-linkedin', 2, 1 WHERE (SELECT COUNT(*) FROM social_links) = 1;
INSERT INTO social_links (platform, url, icon_class, display_order, is_visible)
SELECT 'Instagram', 'https://www.instagram.com/abeelash901?igsh=NTY5N3gwdTd2YTg0', 'fab fa-instagram', 3, 1 WHERE (SELECT COUNT(*) FROM social_links) = 2;
INSERT INTO social_links (platform, url, icon_class, display_order, is_visible)
SELECT 'Facebook', '', 'fab fa-facebook', 4, 1 WHERE (SELECT COUNT(*) FROM social_links) = 3;

INSERT OR IGNORE INTO site_settings (
  id, hero_greeting, hero_cta_text, about_heading, contact_heading,
  contact_email, footer_text, seo_title, seo_description,
  section_visibility_json, publish_status, last_published_at
) VALUES (
  1,
  'Hello, I''m',
  'Download Resume',
  'About Me',
  'Contact Me',
  '',
  'Designed and Developed by Abeelash R © 2026',
  'Abeelash R Portfolio',
  'Personal portfolio of Abeelash R - Computer Science and Engineering student.',
  '{"about":true,"education":true,"skills":true,"stats":true,"projects":true,"certificates":true,"experience":true,"contact":true}',
  'published',
  datetime('now')
);
