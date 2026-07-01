const fs = require("fs");
const path = require("path");

const EMAIL_RE = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g;
const PHONE_RE = /(?:\+?\d{1,3}[\s\-]?)?(?:\(?\d{2,5}\)?[\s\-]?)?\d{4,10}/g;
const LINKEDIN_RE = /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[\w\-]+/gi;
const GITHUB_RE = /(?:https?:\/\/)?(?:www\.)?github\.com\/[\w\-]+/gi;
const PORTFOLIO_RE = /(?:https?:\/\/)?(?:www\.)?(?:[a-zA-Z0-9\-]+\.vercel\.app|[a-zA-Z0-9\-]+\.netlify\.app|[a-zA-Z0-9\-]+\.github\.io)/gi;
const LEETCODE_RE = /(?:https?:\/\/)?(?:www\.)?leetcode\.com\/(?:u\/)?[\w\-]+/gi;
const HACKERRANK_RE = /(?:https?:\/\/)?(?:www\.)?hackerrank\.com\/(?:profile\/)?[\w\-]+/gi;
const URL_RE = /(?:https?:\/\/|www\.)\S+/gi;

const SKILL_DICTIONARY = [
  "JavaScript", "TypeScript", "Python", "Java", "C++", "C#", "Go", "Rust",
  "Ruby", "PHP", "Swift", "Kotlin", "Scala", "R", "MATLAB",
  "React", "Angular", "Vue", "Node.js", "Express", "Django", "Flask",
  "Spring", "Spring Boot", "Next.js", "Svelte", "jQuery", "Tailwind", "Bootstrap",
  "HTML", "CSS", "SASS", "LESS",
  "SQL", "MySQL", "PostgreSQL", "MongoDB", "Redis", "Elasticsearch",
  "AWS", "Azure", "GCP", "Docker", "Kubernetes", "Terraform",
  "Git", "Linux", "REST", "GraphQL", "gRPC",
  "TensorFlow", "PyTorch", "Pandas", "NumPy", "Scikit-learn",
  "Machine Learning", "Deep Learning", "NLP", "Computer Vision",
  "Data Structures", "Algorithms", "OOP", "Design Patterns",
  "Agile", "Scrum", "CI/CD", "Jenkins", "GitHub Actions",
  "FastAPI", "Firebase", "Supabase", "Postman", "WebSockets",
];

// Section detection
const SECTION_PATTERNS = [
  { key: "summary", re: /^(SUMMARY|PROFESSIONAL\s+SUMMARY|CAREER\s+SUMMARY|OBJECTIVE|CAREER\s+OBJECTIVE|PROFILE|ABOUT\s*ME|ABOUT)(\s*.*)?$/i },
  { key: "education", re: /^(EDUCATION|ACADEMICS|ACADEMIC\s+BACKGROUND|EDUCATIONAL\s+QUALIFICATIONS?|ACADEMIC\s+QUALIFICATIONS?|EDUCATION\s+DETAILS)(\s*.*)?$/i },
  { key: "skills", re: /^(SKILLS|TECHNICAL\s+SKILLS|TECHNOLOGIES|TECH\s+STACK|TOOLS\s*&?\s*TECHNOLOGIES|CORE\s+COMPETENCIES|PROGRAMMING\s+LANGUAGES|LANGUAGES\s+AND\s+TOOLS)(\s*.*)?$/i },
  { key: "experience", re: /^(EXPERIENCE|WORK\s+EXPERIENCE|EMPLOYMENT|EMPLOYMENT\s+HISTORY|WORK\s+HISTORY|PROFESSIONAL\s+EXPERIENCE|INTERNSHIPS?|TRAINING|HISTORY)(\s*.*)?$/i },
  { key: "projects", re: /^(PROJECTS|TECHNICAL\s+PROJECTS|SELECTED\s+PROJECTS|PERSONAL\s+PROJECTS|ACADEMIC\s+PROJECTS|PROJECT\s+EXPERIENCE|PROJECT\s+WORK)(\s*.*)?$/i },
  { key: "awards", re: /^(AWARDS|CERTIFICATIONS?|CERTIFICATES|ACHIEVEMENTS?|ACCOMPLISHMENTS|HONORS|EXTRA\s+CURRICULAR|PUBLICATIONS?|RESEARCH|LANGUAGES?|INTERESTS?|ACTIVITIES|CONTACT|REFERENCES?|VOLUNTEER(?:ING)?)(\s*(?:&|AND)\s*[A-Z\s]+)?$/i },
];

function sanitizeResumeText(text) {
  return String(text || "")
    .replace(/\r/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/--\s*\d+\s+of\s+\d+\s*--/gi, "")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

function getSectionForHeader(line) {
  const normalized = line
    .trim()
    .replace(/^[^\w]+|[^\w]+$/g, "")
    .replace(/\s+/g, " ");
  if (!normalized || normalized.length > 80) return null;

  for (const { key, re } of SECTION_PATTERNS) {
    if (re.test(normalized)) return key;
  }
  return null;
}

function detectSections(text) {
  const sections = {
    summary: "",
    education: "",
    skills: "",
    experience: "",
    projects: "",
    awards: "",
    unclassified: "",
  };

  const lines = sanitizeResumeText(text).split("\n");
  let currentSection = "unclassified";

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const inlineHeader = trimmed.match(/^([A-Z][A-Z\s/&-]{2,40})\s*[:\-]\s+(.+)$/);
    if (inlineHeader) {
      const section = getSectionForHeader(inlineHeader[1]);
      if (section) {
        currentSection = section;
        sections[currentSection] += inlineHeader[2] + "\n";
        continue;
      }
    }

    const section = getSectionForHeader(trimmed);
    if (section) {
      currentSection = section;
      continue;
    }
    
    sections[currentSection] += line + "\n"; // Preserve formatting where possible
  }

  return sections;
}

// Sub-parsing utilities
const DATE_RANGE_RE = /\b(?:(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,]*\d{4})|(?:\d{1,2}\/\d{4})|(?:19|20)\d{2})\s*(?:(?:-|\u2013|\u2014|\bto\b)\s*(?:(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,]*\d{4})|(?:\d{1,2}\/\d{4})|(?:19|20)\d{2}|Present|Current))?/gi;

function extractDateRange(text) {
  const matches = text.match(DATE_RANGE_RE);
  if (!matches) return { start: null, end: null, cleanText: text };

  let start = null;
  let end = null;
  const raw = matches[0];
  
  if (/(?:-|\u2013|\u2014|\bto\b)/i.test(raw)) {
    const parts = raw.split(/(?:-|\u2013|\u2014|\bto\b)/i).map(p => p.trim());
    start = parts[0] || null;
    end = parts[1] || null;
  } else {
    start = raw.trim();
  }
  
  const cleanText = text.replace(DATE_RANGE_RE, "").trim();
  return { start, end, cleanText };
}

function parseSkillsSection(skillsText) {
  if (!skillsText) return [];
  const found = [];
  for (const skill of SKILL_DICTIONARY) {
    const escaped = skill.replace(/[+#.]/g, "\\$&");
    const re = new RegExp(`\\b${escaped}\\b`, "i");
    if (re.test(skillsText)) {
      found.push(skill);
    }
  }
  return [...new Set(found)];
}

function titleCaseName(name) {
  if (!name) return null;
  const trimmed = name.trim().replace(/\s+/g, " ");
  if (!trimmed) return null;
  if (trimmed === trimmed.toUpperCase()) {
    return trimmed.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
  }
  return trimmed;
}

function isGradeToken(value) {
  return /^(?:cgpa|gpa)?\s*\d{1,3}(?:\.\d+)?\s*(?:%|percentage|percent|\/10|\/100)?$/i.test(value.trim()) ||
    /\b(?:percentage|percent|cgpa|gpa)\b/i.test(value);
}

function cleanEducationLine(line) {
  return line
    .split(/\t+|\s{2,}|\s+\|\s+/)
    .map((part) => part.trim())
    .filter((part) => part && !isGradeToken(part))
    .join(" ")
    .replace(/\b\d{1,3}(?:\.\d+)?\s*(?:%|percentage|percent)\b/gi, "")
    .replace(/\b(?:CGPA|GPA)[:\s]*\d+(?:\.\d+)?(?:\/10|\/100)?\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Education extraction
function parseEducationSection(educationText) {
  const education = [];
  if (!educationText) return education;

  const degreeKeywords = ["Bachelor", "Master", "PhD", "Ph.D", "B.Tech", "M.Tech", "B.Sc", "M.Sc", "B.A", "M.A", "B.E", "M.E", "Degree", "Diploma"];
  const instKeywords = ["University", "College", "Institute", "School", "Academy"];

  // If the section lacks structural blank lines, fall back to sequential line parsing
  const lines = educationText.split("\n").map(l => l.trim()).filter(Boolean);
  
  let current = {};
  
  const pushCurrent = () => {
    if (current.institution || current.degree) {
      education.push({ ...current });
    }
    current = {};
  };

  for (const line of lines) {
    const { start, end, cleanText } = extractDateRange(line);
    if (end) current.end_year = parseInt(end.match(/\d{4}/)?.[0] || 0, 10) || null;
    else if (start) current.end_year = parseInt(start.match(/\d{4}/)?.[0] || 0, 10) || null;
    
    // Also try catching stray 4-digit years for graduation
    if (!current.end_year) {
      const yearMatch = line.match(/\b(19|20)\d{2}\b/g);
      if (yearMatch) current.end_year = parseInt(yearMatch[yearMatch.length - 1], 10);
    }
    
    // Check semantic clues
    const isDegree = degreeKeywords.some(k => line.toLowerCase().includes(k.toLowerCase()));
    const isInstitution = instKeywords.some(k => line.toLowerCase().includes(k.toLowerCase()));
    
    let stripped = cleanEducationLine(line)
                       .replace(/\b(19|20)\d{2}\b/g, "")
                       .replace(/[\-\u2013\u2014|,]+(?:$|(?=\s))/g, "") // trim trailing punctuation
                       .trim();
                       
    // Strip grades and generic location artifacts
    stripped = stripped.replace(/CGPA[:\s\d.]+|GPA[:\s\d.]+|%|Percentage|\/10|\/100/gi, "")
                       .replace(/(?:[,\-\|]\s*)?\b(?:Remote|On-site|Hybrid)\b[,\s]*/i, "") // anywhere in string
                       .replace(/(?:[,\-\|]\s*)?(?:New York|San Francisco|Seattle|London|Bengaluru|Bangalore|Hyderabad|Delhi|Mumbai|Pune|Chennai|Kolkata|India|USA|UK|Canada)[,\s\w]*$/i, "")
                       .trim();
                       
    // If there's a big whitespace gap, assume the right side is location/fluff
    if (stripped.includes("   ")) {
       stripped = stripped.split(/\s{3,}/)[0].trim();
    }

    if (!stripped) {
      continue;
    }

    if (isInstitution && !current.institution) {
      current.institution = stripped.replace(/[,\-|]+\s*$/, "").trim();
    } else if (isDegree && !current.degree) {
      // Try to isolate degree and field
      // "B.Tech in Computer Science"
      const match = stripped.match(/^(.*?)\s+(?:in|of)\s+(.+?)(?:\||,|$)/i);
      if (match) {
        current.degree = match[1].trim();
        current.field = match[2].replace(/\s*\([^)]+\)\s*$/g, "").trim();
      } else {
        current.degree = stripped.split(/[\|,]/)[0].trim();
      }
    } else if (!isInstitution && !isDegree && current.institution && current.degree) {
      // Could be location or fluff, ignore unless we extract a field
    } else if (stripped.length >= 2 && stripped.length < 60 && !current.institution) {
        // Fallback for institutions missing generic keywords
        current.institution = stripped.replace(/[,\-|]+\s*$/, "").trim();
    }

    // A single line could contain both, e.g. "B.Tech in CS | MVGR College"
    if (isDegree && isInstitution && line.includes("|")) {
      const parts = line.split("|").map(p => p.trim());
      parts.forEach(p => {
        if (degreeKeywords.some(k => p.toLowerCase().includes(k.toLowerCase()))) {
           const dm = p.match(/^(.*?)(?:in|of)\s+([a-zA-Z\s&]+)$/i);
           if (dm) { current.degree = dm[1].trim(); current.field = dm[2].trim(); }
           else current.degree = p;
        }
        else if (instKeywords.some(k => p.toLowerCase().includes(k.toLowerCase()))) current.institution = p;
      });
    }
    
    // Assume start of new block if we hit a new year or new degree while already possessing one
    if (current.institution && current.degree && current.end_year) {
      pushCurrent();
    }
  }
  pushCurrent();
  
  return education;
}

// Experience extraction
function parseExperienceSection(expText) {
  const experience = [];
  if (!expText) return experience;

  const lines = expText.split("\n").map(l => l.trim()).filter(Boolean);
  let current = {};
  
  const roleKeywords = /\b(Engineer|Developer|Intern|Analyst|Manager|Lead|Designer|Consultant|Scientist|Architect)\b/i;
  // Generic location pattern to strip from lines
  const locationStripRe = /\b(?:Remote|On-site|Hybrid)\b[,\s]*/gi;
  const cityStripRe = /(?:[,\-\|\s]+)?(?:\(?[^)]*NDA[^)]*\)?\s*)?(?:New York|San Francisco|Seattle|London|Bengaluru|Bangalore|Hyderabad|Delhi|Mumbai|Pune|Chennai|Kolkata|Vizianagaram|Visakhapatnam|India|USA|UK|Canada)[,\s\w]*$/i;

  const stripLocationFromText = (t) => {
    return t.replace(locationStripRe, "")
            .replace(cityStripRe, "")
            .replace(/[,\-\|\s]+$/, "")
            .trim();
  };

  const pushCurrent = () => {
    if (current.company || current.title) {
       if (current.summary) current.summary = current.summary.trim();
       experience.push({ ...current });
    }
    current = { summary: "" };
  };

  current = { summary: "" };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isBullet = /^(?:\u2022|-|\*)/.test(line);
    
    if (isBullet) {
       current.summary += line.replace(/^(?:\u2022|-|\*)\s*/, "") + " ";
       continue;
    }

    const { start, end, cleanText } = extractDateRange(line);
    
    // A new experience block starts when we detect a DATE on this line
    if (start) {
      // Push any existing block
      if (current.company || current.title) {
        pushCurrent();
      }
      
      current.start = start; 
      current.end = end;

      // Clean the non-date portion of this line
      let text = cleanText.replace(/\u00a7.*$/, "").replace(/2\s*Live\s*Demo.*/i, "").trim();
      text = text.replace(/^[,\-\|\s]+|[,\-\|\s]+$/g, "");
      text = stripLocationFromText(text);
      
      // If text is wide enough to split, it might be whitespace gap
      if (text.includes("   ")) {
        text = text.split(/\s{3,}/)[0].trim();
      }

      // Determine if this line contains "Title, Company" or "Company, Title" or just one of them
      // Only use comma, pipe, or " at " as separators (NOT dashes/en-dashes which appear in titles)
      if (/[,\|]|\bat\b/i.test(text) && roleKeywords.test(text)) {
         let sep = null;
         if (text.includes(",")) sep = ",";
         else if (text.includes("|")) sep = "|";
         else if (text.includes(" at ")) sep = " at ";
         
         if (sep) {
           const parts = text.split(sep).map(p => p.trim()).filter(Boolean);
           if (parts.length >= 2) {
             if (roleKeywords.test(parts[0])) {
               current.title = parts[0];
               current.company = parts.slice(1).join(sep).trim();
             } else if (roleKeywords.test(parts[parts.length - 1]) || roleKeywords.test(parts[1])) {
               current.company = parts[0];
               current.title = parts.slice(1).join(sep).trim();
             } else {
               current.company = text;
             }
           } else {
             current.company = text;
           }
         } else {
           current.company = text;
         }
      } else if (roleKeywords.test(text)) {
         current.title = text;
      } else if (text) {
         current.company = text;
      }
      
      // Check the immediate next line to complete the title/company pair.
      if (i + 1 < lines.length) {
         const nextLine = lines[i+1];
         const nextIsBullet = /^(?:\u2022|-|\*)/.test(nextLine);
         const nextDates = extractDateRange(nextLine);
         
         if (!nextIsBullet && !nextDates.start) {
            let nextClean = nextLine.replace(/^[,\-\|\s]+|[,\-\|\s]+$/g, "").trim();
            nextClean = stripLocationFromText(nextClean);
            
            if (!nextClean || nextClean.length <= 2) {
               i++; // Empty after stripping, so skip it.
            } else if (!current.title && roleKeywords.test(nextClean)) {
               current.title = nextClean;
               i++;
            } else if (!current.company && nextClean.length > 3) {
               current.company = nextClean;
               i++;
            } else {
               // Both title and company are already set; skip this subtitle line.
               i++;
            }
         }
      }
    } else if (current.company || current.title) {
      // Non-date, non-bullet line while building a block; append to summary.
      current.summary += line + " ";
    }
  }
  pushCurrent();

  // Clean up
  const cleanedExperience = [];
  experience.forEach(exp => {
    if (exp.company && /^(?:Remote|On-site|Hybrid)$/i.test(exp.company)) exp.company = null;
    if (exp.company || exp.title) cleanedExperience.push(exp);
  });

  return cleanedExperience;
}

// Project extraction
function parseProjectsSection(projectsText) {
  const projects = [];
  if (!projectsText) return projects;

  const lines = projectsText.split("\n").map(l => l.trim()).filter(Boolean);
  let current = {};
  const linkLabelRe = /^(?:code|demo|live demo|source code|github|view|project link)(?:\s+(?:code|demo|link|view))*$/i;

  const pushCurrent = () => {
    if (current.name) {
       if (current.description) current.description = current.description.trim();
       current.technologies = [...new Set(current.technologies || [])];
       projects.push({ ...current });
    }
    current = { description: "", technologies: [] };
  };

  current = { description: "", technologies: [] };

  const splitHeaderAndTech = (raw) => {
    let text = raw.replace(/\u00a7.*$/g, "").replace(/[\u00ef2\u00d0_]\s*(Live Demo|Code|Demo)/gi, "").trim();
    text = text.replace(/^[,\-\|\s]+|[,\-\|\s]+$/g, "");
    if (!text || linkLabelRe.test(text)) return { name: null, technologies: [] };

    if (text.includes("|")) {
      const parts = text.split("|").map(p => p.trim()).filter(Boolean);
      return {
        name: parts[0] || null,
        technologies: parts.slice(1).join(", ").split(/[,/]/).map(t => t.trim()).filter(Boolean),
      };
    }

    // Do not attempt implicit tech extraction on obvious sentences or continuation paragraphs
    if (/[.!?]\s+[A-Z]/.test(text) || text.length > 80 || /^(?:by|for|and|with|logic|logic|database|effectively|showcasing)\b/i.test(text)) {
      return { name: text, technologies: [] };
    }

    const techMatches = [];
    for (const skill of SKILL_DICTIONARY) {
      const escaped = skill.replace(/[+#.]/g, "\\$&");
      const re = new RegExp(`\\b${escaped}\\b`, "i");
      const match = text.match(re);
      if (match) techMatches.push({ index: match.index, value: skill });
    }

    if (techMatches.length > 0) {
      techMatches.sort((a, b) => a.index - b.index);
      const firstTech = techMatches[0];
      const prefix = text.slice(0, firstTech.index).replace(/[,\-:|]+$/, "").trim();
      
      // If the string after the technology has no commas and is long, it's likely a sentence fragment, not a tech list.
      const suffix = text.slice(firstTech.index);
      if (suffix.length > 30 && !suffix.includes(",")) {
        return { name: text, technologies: [] };
      }

      if (prefix.length >= 2) {
        const technologies = suffix.split(/[,/]/).map(t => t.trim()).filter(Boolean);
        return { name: prefix, technologies };
      }
    }

    return { name: text, technologies: [] };
  };

  for (const line of lines) {
    const isBullet = /^(?:\u2022|-|\*)/.test(line);
    const { start, end, cleanText } = extractDateRange(line);
    const cleanedLine = cleanText.trim();
    
    if (isBullet) {
       current.description += line.replace(/^(?:\u2022|-|\*)\s*/, "") + " ";
       continue;
    }

    if (current.name && /^(?:developed|engineered|built|created|implemented|designed|launched|optimized|integrated|worked|contributed|created|architected)\b/i.test(cleanedLine)) {
      current.description += cleanedLine + " ";
      continue;
    }
    
    const parsed = splitHeaderAndTech(cleanedLine);
    if (!parsed.name && parsed.technologies.length === 0) continue;
    
    if (start) { current.start = start; current.end = end; }

    const looksLikeTechOnly = parsed.name && parsed.technologies.length === 0 &&
      parseSkillsSection(parsed.name).length > 0 &&
      parsed.name.split(/\s+/).length <= 8;

    if (current.name && !current.description && looksLikeTechOnly) {
      current.technologies.push(...parsed.name.split(/[,/]/).map(t => t.trim()).filter(Boolean));
      continue;
    }

    const isShortHeader = parsed.name && parsed.name.length < 60 && /^[A-Z0-9]/.test(parsed.name) && !/[.,;!?]\s*$/.test(parsed.name);

    const startsNewProject = current.name && current.description &&
      (parsed.technologies.length > 0 || start != null || isShortHeader);

    if (startsNewProject) {
      pushCurrent();
    }

    if (!current.name) {
      current.name = parsed.name;
      current.technologies.push(...parsed.technologies);
    } else if (parsed.technologies.length > 0 && current.description === "") {
      if (parsed.name && parsed.name !== current.name) current.name = current.name || parsed.name;
      current.technologies.push(...parsed.technologies);
    } else {
      current.description += cleanText + " ";
    }
  }
  pushCurrent();

  return projects;
}

// Headline & Skills
function extractHeadline(summaryText) {
  if (!summaryText) return null;
  
  // Priority 1: Explicit exact matches of standard professional titles
  const exactRoles = [
    "Software Development Engineer", "Software Engineer", "SDE",
    "Full Stack Developer", "Full Stack Engineer",
    "Backend Developer", "Backend Engineer",
    "Frontend Developer", "Frontend Engineer",
    "Data Scientist", "Data Engineer", "Machine Learning Engineer", "AI/ML Engineer",
    "Web Developer", "Cloud Engineer", "DevOps Engineer", "UI/UX Designer",
    "Mobile Developer", "iOS Developer", "Android Developer"
  ];

  for (const role of exactRoles) {
     const roleRegex = new RegExp(`\\b${role.replace(/\//g, '\\/')}\\b`, "i");
     if (roleRegex.test(summaryText)) return role;
  }

  // Priority 2: Synthesize derived headline from the summary/objective sentences
  const generateMatch = summaryText.match(/(?:passionate|experienced|enthusiastic|entry-level|creative|dedicated|motivated|driven|certified|recent)?\s*(?:aspiring to be an? |seeking an? |seeking opportunities in |looking for )?([a-zA-Z\s\/\-]+?(?:Engineer|Developer|Scientist|Architect|Manager|Analyst|Consultant|Designer|Lead|Administrator|Specialist|Enthusiast))\b/i);
  
  if (generateMatch && generateMatch[1]) {
      let candidate = generateMatch[1].trim();
      candidate = candidate.replace(/^(?:an?\s+)/i, ""); // Strip leading "a " or "an "
      if (candidate.split(/\s+/).length <= 6) { // Ensure it is short
         return candidate.split(/\s+/)
            .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
            .join(" ");
      }
  }

  return null;
}

function extractName(unclassifiedText) {
  const lines = unclassifiedText.split("\n").map(l => l.trim()).filter(Boolean);
  if (lines.length === 0) return null;
  const first = lines[0];
  if (first.length < 60 && /^[A-Za-z\s.\-']+$/.test(first)) return titleCaseName(first);
  return null;
}

// Links & Location
function extractLinks(allUrls, text) {
  let linkedin = (text.match(LINKEDIN_RE) || [])[0] || null;
  let github = (text.match(GITHUB_RE) || [])[0] || null;
  let portfolio = (text.match(PORTFOLIO_RE) || [])[0] || null;
  let leetcode = (text.match(LEETCODE_RE) || [])[0] || null;
  let hackerrank = (text.match(HACKERRANK_RE) || [])[0] || null;
  const other = [];

  for (const url of allUrls) {
    const lower = url.toLowerCase();
    
    if (lower.includes("linkedin.com/in/") && !linkedin) {
       linkedin = url;
    } else if (lower.includes("github.com/") && !github) {
       github = url;
    } else if (lower.includes("leetcode.com") && !leetcode) {
       leetcode = url;
    } else if (lower.includes("hackerrank.com") && !hackerrank) {
       hackerrank = url;
    } else if ((lower.includes("vercel.app") || lower.includes("netlify.app") || lower.includes("github.io")) && !portfolio) {
       portfolio = url;
    } else {
       // Avoid duplicating primary elements into other
       if (!lower.includes("linkedin.com/in/") && url !== github) {
          other.push(url);
       }
    }
  }

  // Inject specific competitive programming sites back into other if present
  if (leetcode) other.push(leetcode);
  if (hackerrank) other.push(hackerrank);

  return { linkedin, github, portfolio, other: [...new Set(other)] };
}

const STATE_ABBREVIATIONS = {
  "AP": "Andhra Pradesh", "TS": "Telangana", "KA": "Karnataka",
  "MH": "Maharashtra",   "TN": "Tamil Nadu", "KL": "Kerala",
  "DL": "Delhi",         "WB": "West Bengal", "GJ": "Gujarat",
  "RJ": "Rajasthan",     "UP": "Uttar Pradesh", "MP": "Madhya Pradesh",
  "HR": "Haryana",       "PB": "Punjab",     "JK": "Jammu and Kashmir",
  "GA": "Goa",           "HP": "Himachal Pradesh", "OR": "Odisha",
  "BR": "Bihar",         "JH": "Jharkhand",  "CG": "Chhattisgarh",
  "AS": "Assam",         "NL": "Nagaland",   "ML": "Meghalaya",
  "MN": "Manipur",       "MZ": "Mizoram",    "TR": "Tripura",
  "SK": "Sikkim",        "AR": "Arunachal Pradesh",
};

function extractLocation(text) {
  const stateAbbrs = Object.keys(STATE_ABBREVIATIONS).join("|");
  const statePattern = new RegExp(`([A-Z][a-z]+(?:\\s[A-Z][a-z]+)?)\\s*,\\s*(${stateAbbrs})\\s*,\\s*India`, "i");
  const stateMatch = text.match(statePattern);
  
  if (stateMatch) {
    const city = stateMatch[1].trim();
    const abbr = stateMatch[2].toUpperCase();
    const region = STATE_ABBREVIATIONS[abbr] || abbr;
    return `${city}, ${region}, India`;
  }

  return null; // Merge engine prefers CSV location or raw location string extraction fallback later
}

// Entry
async function parseResume(filePath) {
  let PDFParse;
  try {
    ({ PDFParse } = require("pdf-parse"));
  } catch (err) {
    return emptyResumeProfile();
  }

  const dataBuffer = fs.readFileSync(filePath);
  let text = "";
  const allUrls = new Set();
  
  try {
    const parser = new PDFParse({ data: new Uint8Array(fs.readFileSync(filePath)) });
    await parser.load();
    const result = await parser.getText();
    text = (result && result.text) || "";
    
    try {
       for (let i = 1; i <= parser.doc.numPages; i++) {
          const page = await parser.doc.getPage(i);
          const annots = await page.getAnnotations();
          annots.forEach(a => { if (a.url) allUrls.add(a.url); });
       }
    } catch (e) {
       console.log("[Extraction Debug] Annotation extraction failed natively: ", e.message);
    }

  } catch (err) {
    console.log("PDFPARSE FAILED: ", err.stack);
    return emptyResumeProfile();
  }

  // Fallback: strictly extract all visible URLs natively embedded in standard text flow
  const textUrls = text.match(/(?:https?:\/\/|www\.)[^\s()[\]<>]+/gi) || [];
  textUrls.forEach(u => allUrls.add(u));
  const urlArray = [...allUrls];
  
  if (urlArray.length > 0) {
      console.log(`\n[Extraction Debug] Found ${urlArray.length} URL(s) in PDF:`);
      urlArray.forEach(u => console.log("  - " + u));
  }

  const sections = detectSections(text);
  const emails = [...new Set(text.match(EMAIL_RE) || [])];
  const phones = [...new Set((text.match(PHONE_RE) || []).map(p => p.replace(/[\s\-()]/g, "")).filter(p => p.length >= 7))];

  return {
    source: "resume",
    source_id: path.basename(filePath),
    full_name: extractName(sections.unclassified),
    headline: extractHeadline(sections.summary || sections.unclassified),
    emails,
    phones,
    skills: parseSkillsSection(sections.skills),
    education: parseEducationSection(sections.education),
    experience: parseExperienceSection(sections.experience),
    projects: parseProjectsSection(sections.projects),
    links: extractLinks(urlArray, text),
    location_raw: extractLocation(text) || sections.unclassified.substring(0, 150),
    _raw_text: text,
  };
}

function emptyResumeProfile() {
  return {
    source: "resume",
    source_id: null,
    full_name: null, emails: [], phones: [],
    skills: [], education: [], experience: [], projects: [],
    links: { linkedin: null, github: null, portfolio: null, other: [] },
    location_raw: null, _raw_text: "",
  };
}

module.exports = {
  parseResume, detectSections, parseSkillsSection,
  parseExperienceSection, parseEducationSection, parseProjectsSection,
};

