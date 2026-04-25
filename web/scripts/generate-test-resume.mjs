import fs from 'node:fs/promises';
import path from 'node:path';
import React from 'react';
import { Document, Link, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer';

const h = React.createElement;

const outputPath = path.resolve(process.cwd(), 'public/test-resume-template.pdf');

const resume = {
  basics: {
    name: 'Alex Chen',
    role: 'AI Product Manager',
    location: 'Shanghai, China',
    phone: '+86 138-0000-0000',
    email: 'alex.chen@example.com',
    website: 'https://resumevibe.app',
    linkedin: 'https://www.linkedin.com/in/alex-chen',
    github: 'https://github.com/alexchen',
    summary:
      'Product manager with 5+ years of experience building AI-native workflows across job search, creator tools, and SaaS platforms. Strong at turning messy user problems into MVPs, driving cross-functional execution, and shipping polished user experiences.',
  },
  skills: [
    'AI product strategy',
    'LLM prompting',
    'Resume personalization',
    'Growth experiments',
    'SQL',
    'Figma',
    'Notion',
    'Python automation',
    'Next.js',
    'Supabase',
  ],
  experience: [
    {
      company: 'ResumeVibe',
      title: 'Founding Product Manager',
      period: '2024.04 - Present',
      bullets: [
        'Designed an MVP that ingests candidate experience, rewrites role-specific resumes, generates portfolio pages, and tracks application pipelines in one workflow.',
        'Defined the core data model for profile atoms, project evidence, role analysis, applications, and portfolio sharing links.',
        'Partnered with design and engineering to launch an end-to-end prototype in 3 weeks, reducing manual resume tailoring time from 45 minutes to under 8 minutes.',
      ],
    },
    {
      company: 'Nova Labs',
      title: 'Senior Product Manager',
      period: '2021.07 - 2024.03',
      bullets: [
        'Led a B2B workflow automation product from 0 to 1 and grew monthly active teams from 0 to 320 within the first year.',
        'Introduced AI-assisted content generation and review flows that improved task completion rate by 22%.',
        'Built a data dashboard across acquisition, activation, and retention metrics to support weekly product decisions.',
      ],
    },
    {
      company: 'BrightData Tech',
      title: 'Product Manager',
      period: '2018.06 - 2021.06',
      bullets: [
        'Owned web and mobile roadmap for a career development platform serving students and early-career candidates.',
        'Improved resume completion rate by 31% through onboarding redesign, template simplification, and guided content hints.',
        'Coordinated recruiters, operations, and engineering to ship an interview feedback module used by 120+ hiring partners.',
      ],
    },
  ],
  projects: [
    {
      name: 'JD-to-Resume Rewriter',
      subtitle: 'LLM-powered resume customization engine',
      bullets: [
        'Built prompt chains to extract JD requirements, map user evidence, and generate high-signal bullets for each target role.',
        'Added structured guardrails to preserve truthful claims while optimizing wording for relevance and ATS readability.',
      ],
    },
    {
      name: 'Dynamic Portfolio Website',
      subtitle: 'Shareable portfolio page generator',
      bullets: [
        'Designed a portfolio schema that combines narrative copy, project artifacts, links, and media blocks into a shareable landing page.',
        'Created role-aware sections so hiring managers can see the most relevant project stories without scrolling through generic content.',
      ],
    },
  ],
  education: {
    school: 'Zhejiang University',
    degree: 'B.S. in Information Management and Information Systems',
    period: '2014 - 2018',
  },
};

const styles = StyleSheet.create({
  page: {
    paddingTop: 30,
    paddingBottom: 34,
    paddingHorizontal: 34,
    fontSize: 10.5,
    lineHeight: 1.45,
    color: '#1f2937',
    backgroundColor: '#ffffff',
  },
  header: {
    borderBottom: '1 solid #d1d5db',
    paddingBottom: 14,
    marginBottom: 14,
  },
  name: {
    fontSize: 23,
    fontWeight: 700,
    color: '#111827',
  },
  role: {
    marginTop: 4,
    fontSize: 12,
    color: '#374151',
  },
  contactRow: {
    marginTop: 8,
    display: 'flex',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  contactText: {
    fontSize: 9.5,
    color: '#4b5563',
  },
  link: {
    fontSize: 9.5,
    color: '#0f766e',
    textDecoration: 'none',
  },
  section: {
    marginTop: 10,
  },
  sectionTitle: {
    marginBottom: 7,
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: '#111827',
  },
  summary: {
    color: '#374151',
  },
  chips: {
    display: 'flex',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingVertical: 4,
    paddingHorizontal: 7,
    border: '1 solid #d1d5db',
    borderRadius: 12,
    fontSize: 9.2,
    color: '#374151',
    backgroundColor: '#f9fafb',
  },
  item: {
    marginBottom: 9,
  },
  itemHeader: {
    display: 'flex',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  itemTitle: {
    fontSize: 10.8,
    fontWeight: 700,
    color: '#111827',
  },
  itemMeta: {
    color: '#6b7280',
    fontSize: 9.5,
  },
  subtitle: {
    marginTop: 2,
    marginBottom: 4,
    color: '#4b5563',
    fontSize: 9.8,
  },
  list: {
    marginTop: 2,
    display: 'flex',
    gap: 3,
  },
  bulletRow: {
    display: 'flex',
    flexDirection: 'row',
    gap: 6,
    alignItems: 'flex-start',
  },
  bullet: {
    width: 8,
    fontSize: 11,
    lineHeight: 1.2,
    color: '#0f766e',
  },
  bulletText: {
    flex: 1,
    color: '#374151',
  },
  educationRow: {
    display: 'flex',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
});

function Section({ title, children }) {
  return h(
    View,
    { style: styles.section },
    h(Text, { style: styles.sectionTitle }, title),
    children,
  );
}

function BulletList({ items }) {
  return h(
    View,
    { style: styles.list },
    ...items.map((item, index) =>
      h(
        View,
        { key: `${item.slice(0, 20)}-${index}`, style: styles.bulletRow },
        h(Text, { style: styles.bullet }, '•'),
        h(Text, { style: styles.bulletText }, item),
      ),
    ),
  );
}

function ResumeDocument() {
  return h(
    Document,
    null,
    h(
      Page,
      { size: 'A4', style: styles.page },
      h(
        View,
        { style: styles.header },
        h(Text, { style: styles.name }, resume.basics.name),
        h(Text, { style: styles.role }, `${resume.basics.role} | ${resume.basics.location}`),
        h(
          View,
          { style: styles.contactRow },
          h(Text, { style: styles.contactText }, resume.basics.phone),
          h(Text, { style: styles.contactText }, resume.basics.email),
          h(Link, { src: resume.basics.website, style: styles.link }, resume.basics.website),
          h(Link, { src: resume.basics.linkedin, style: styles.link }, 'LinkedIn'),
          h(Link, { src: resume.basics.github, style: styles.link }, 'GitHub'),
        ),
      ),
      h(Section, { title: 'Professional Summary' }, h(Text, { style: styles.summary }, resume.basics.summary)),
      h(
        Section,
        { title: 'Core Skills' },
        h(
          View,
          { style: styles.chips },
          ...resume.skills.map((skill) => h(Text, { key: skill, style: styles.chip }, skill)),
        ),
      ),
      h(
        Section,
        { title: 'Experience' },
        ...resume.experience.map((item) =>
          h(
            View,
            { key: `${item.company}-${item.title}`, style: styles.item },
            h(
              View,
              { style: styles.itemHeader },
              h(Text, { style: styles.itemTitle }, `${item.title} | ${item.company}`),
              h(Text, { style: styles.itemMeta }, item.period),
            ),
            h(BulletList, { items: item.bullets }),
          ),
        ),
      ),
      h(
        Section,
        { title: 'Selected Projects' },
        ...resume.projects.map((project) =>
          h(
            View,
            { key: project.name, style: styles.item },
            h(Text, { style: styles.itemTitle }, project.name),
            h(Text, { style: styles.subtitle }, project.subtitle),
            h(BulletList, { items: project.bullets }),
          ),
        ),
      ),
      h(
        Section,
        { title: 'Education' },
        h(
          View,
          { style: styles.educationRow },
          h(
            View,
            null,
            h(Text, { style: styles.itemTitle }, resume.education.school),
            h(Text, { style: styles.subtitle }, resume.education.degree),
          ),
          h(Text, { style: styles.itemMeta }, resume.education.period),
        ),
      ),
    ),
  );
}

await fs.mkdir(path.dirname(outputPath), { recursive: true });
const buffer = await pdf(h(ResumeDocument)).toBuffer();
await fs.writeFile(outputPath, buffer);

console.log(`Generated test resume PDF at ${outputPath}`);
