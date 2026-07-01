// Maps common aliases to a single canonical skill name.
const SKILL_ALIASES = {
  "reactjs": "React", "react.js": "React", "react js": "React",
  "nodejs": "Node.js", "node": "Node.js", "node js": "Node.js",
  "js": "JavaScript", "javascript": "JavaScript",
  "typescript": "TypeScript", "ts": "TypeScript",
  "py": "Python", "python3": "Python", "python": "Python",
  "css3": "CSS", "css": "CSS",
  "html5": "HTML", "html": "HTML",
  "sql": "SQL", "mysql": "MySQL",
  "postgres": "PostgreSQL", "postgresql": "PostgreSQL",
  "mongo": "MongoDB", "mongodb": "MongoDB",
  "aws": "AWS", "amazon web services": "AWS",
  "gcp": "GCP", "google cloud": "GCP",
  "k8s": "Kubernetes", "kubernetes": "Kubernetes",
  "docker": "Docker", "git": "Git", "linux": "Linux",
  "java": "Java", "c++": "C++", "cpp": "C++",
  "c#": "C#", "csharp": "C#",
  "go": "Go", "golang": "Go", "rust": "Rust",
  "ruby": "Ruby", "php": "PHP", "swift": "Swift",
  "kotlin": "Kotlin", "scala": "Scala", "r": "R",
  "pandas": "Pandas", "numpy": "NumPy",
  "scikit-learn": "Scikit-learn", "sklearn": "Scikit-learn",
  "tensorflow": "TensorFlow", "pytorch": "PyTorch",
  "django": "Django", "flask": "Flask", "spring": "Spring",
  "express": "Express", "expressjs": "Express", "express.js": "Express",
  "angular": "Angular", "angularjs": "Angular",
  "vue": "Vue", "vuejs": "Vue", "vue.js": "Vue",
  "next.js": "Next.js", "nextjs": "Next.js",
  "svelte": "Svelte", "jquery": "jQuery",
  "rest": "REST", "graphql": "GraphQL", "grpc": "gRPC",
  "ci/cd": "CI/CD", "jenkins": "Jenkins", "terraform": "Terraform",
  "redis": "Redis", "elasticsearch": "Elasticsearch",
  "agile": "Agile", "scrum": "Scrum",
  "machine learning": "Machine Learning", "ml": "Machine Learning",
  "deep learning": "Deep Learning", "dl": "Deep Learning",
  "nlp": "NLP", "natural language processing": "NLP",
  "computer vision": "Computer Vision", "cv": "Computer Vision",
};

function normalizeSkill(raw) {
  if (!raw || typeof raw !== "string") return raw;
  const trimmed = raw.trim();
  return SKILL_ALIASES[trimmed.toLowerCase()] || trimmed;
}

function normalizeSkills(skills) {
  if (!Array.isArray(skills)) return [];
  const seen = new Set();
  const result = [];
  for (const s of skills) {
    const canonical = normalizeSkill(s);
    const key = canonical.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(canonical);
    }
  }
  return result;
}

module.exports = { normalizeSkill, normalizeSkills };
