// Fikcyjne oferty używane wyłącznie wtedy, gdy żadne prawdziwe źródło nie
// odpowiada (np. brak internetu). Interfejs wyraźnie oznacza je jako DEMO.
const d = (daysAgo) => new Date(Date.now() - daysAgo * 864e5).toISOString();

export const SAMPLE_JOBS = [
  {
    id: 'demo-1', source: 'Demo', title: 'Senior Frontend Developer (React, TypeScript)',
    company: 'Przykładowa Firma A', url: 'https://example.com/demo-1', location: 'Worldwide',
    tags: ['react', 'typescript', 'javascript', 'css', 'frontend'], type: 'full_time', seniority: 'Senior',
    salaryMin: 70000, salaryMax: 95000, currency: 'USD', date: d(2),
    description: 'We are looking for a senior frontend developer with 5+ years of experience in React and TypeScript. Experience with testing (Jest, Playwright) and design systems is a plus. Fully remote, async-first team.',
  },
  {
    id: 'demo-2', source: 'Demo', title: 'Data Analyst',
    company: 'Przykładowa Firma B', url: 'https://example.com/demo-2', location: 'Europe',
    tags: ['sql', 'python', 'tableau', 'excel', 'data analysis'], type: 'full_time', seniority: 'Mid',
    salaryMin: 45000, salaryMax: 60000, currency: 'EUR', date: d(4),
    description: 'Analyze product and marketing data using SQL and Python. Build dashboards in Tableau or Power BI. Strong communication skills and English B2+ required.',
  },
  {
    id: 'demo-3', source: 'Demo', title: 'Customer Success Manager',
    company: 'Przykładowa Firma C', url: 'https://example.com/demo-3', location: 'EMEA',
    tags: ['customer success', 'saas', 'communication', 'crm', 'hubspot'], type: 'full_time', seniority: 'Mid',
    date: d(1),
    description: 'Own relationships with mid-market customers, run onboarding and QBRs, reduce churn. Experience with HubSpot or Salesforce. Polish and English are a strong plus.',
  },
  {
    id: 'demo-4', source: 'Demo', title: 'Junior Python Developer',
    company: 'Przykładowa Firma D', url: 'https://example.com/demo-4', location: 'Worldwide',
    tags: ['python', 'django', 'sql', 'git', 'backend'], type: 'full_time', seniority: 'Junior',
    salaryMin: 30000, salaryMax: 42000, currency: 'USD', date: d(6),
    description: 'Great opportunity for an early-career developer. You will build APIs with Django and PostgreSQL, write tests and learn from senior engineers. Mentoring program included.',
  },
  {
    id: 'demo-5', source: 'Demo', title: 'Product Designer (UX/UI)',
    company: 'Przykładowa Firma E', url: 'https://example.com/demo-5', location: 'USA only',
    tags: ['figma', 'ux', 'ui', 'design systems', 'user research'], type: 'full_time', seniority: 'Mid',
    salaryMin: 90000, salaryMax: 120000, currency: 'USD', date: d(3),
    description: 'Design end-to-end product experiences in Figma, run user research and usability tests. Must be based in the United States.',
  },
  {
    id: 'demo-6', source: 'Demo', title: 'DevOps Engineer (AWS, Kubernetes)',
    company: 'Przykładowa Firma F', url: 'https://example.com/demo-6', location: 'Europe, UK',
    tags: ['aws', 'kubernetes', 'terraform', 'docker', 'ci/cd', 'devops'], type: 'contract', seniority: 'Senior',
    salaryMin: 80000, salaryMax: 110000, currency: 'EUR', date: d(8),
    description: 'Contract role (B2B) to maintain and scale our AWS infrastructure with Terraform and Kubernetes. On-call rotation once a month.',
  },
  {
    id: 'demo-7', source: 'Demo', title: 'Content Marketing Specialist',
    company: 'Przykładowa Firma G', url: 'https://example.com/demo-7', location: 'Anywhere',
    tags: ['content marketing', 'seo', 'copywriting', 'english', 'social media'], type: 'part_time', seniority: 'Mid',
    date: d(5),
    description: 'Part-time role writing blog posts, newsletters and social media content. SEO knowledge and excellent English writing skills required.',
  },
  {
    id: 'demo-8', source: 'Demo', title: 'Project Manager (Agile, Scrum)',
    company: 'Przykładowa Firma H', url: 'https://example.com/demo-8', location: 'Worldwide',
    tags: ['project management', 'scrum', 'jira', 'agile', 'stakeholder management'], type: 'full_time', seniority: 'Senior',
    salaryMin: 60000, salaryMax: 85000, currency: 'USD', date: d(2),
    description: 'Lead cross-functional software projects using Scrum. PMP, PSM or Prince2 certification is a plus. Excellent communication and organisation skills.',
  },
];
