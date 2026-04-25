/**
 * Resume PDF renderer using @react-pdf/renderer.
 *
 * Kept deliberately minimal — single-page A4, mono section list, no fancy
 * typography. Custom fonts trade off badly with bundle size / cold start;
 * the default Helvetica works fine for ASCII names. CJK glyphs would need
 * a font registration step (TODO when we localize export).
 */

import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  pdf,
} from '@react-pdf/renderer';
import type { ResumeContent } from '@/types/database';

interface RenderInput {
  content: ResumeContent;
  profile: {
    name: string;
    email: string;
    phone: string | null;
    headline: string | null;
    links: { type: string; url: string }[];
  };
  /** PRD 双语导出占位：版式一致，文末附英文说明。正文仍为当前语言。 */
  locale?: 'zh' | 'en';
}

const styles = StyleSheet.create({
  page: { padding: 36, fontSize: 10, lineHeight: 1.5, color: '#111' },
  header: { marginBottom: 12 },
  name: { fontSize: 18, fontWeight: 700, marginBottom: 2 },
  meta: { fontSize: 9, color: '#555' },
  headline: { fontSize: 11, marginTop: 6 },
  sectionTitle: {
    fontSize: 11,
    fontWeight: 700,
    textTransform: 'uppercase',
    marginTop: 14,
    marginBottom: 6,
    paddingBottom: 2,
    borderBottomWidth: 1,
    borderBottomColor: '#000',
  },
  itemTitle: { fontSize: 10, fontWeight: 700, marginTop: 4 },
  bulletRow: { flexDirection: 'row', marginTop: 2 },
  bulletDot: { width: 8 },
  bulletText: { flex: 1 },
});

function ResumeDocument({ content, profile, locale = 'zh' }: RenderInput) {
  const meta = [profile.email, profile.phone, ...profile.links.map((l) => l.url)]
    .filter(Boolean)
    .join('  ·  ');

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.name}>{profile.name || 'Resume'}</Text>
          <Text style={styles.meta}>{meta}</Text>
          {content.headline && <Text style={styles.headline}>{content.headline}</Text>}
        </View>

        {(content.sections ?? []).map((section, i) => (
          <View key={i}>
            <Text style={styles.sectionTitle}>{labelForSection(section.type)}</Text>
            {section.title && <Text style={styles.itemTitle}>{section.title}</Text>}
            {section.bullets.map((b) => (
              <View key={b.id} style={styles.bulletRow}>
                <Text style={styles.bulletDot}>·</Text>
                <Text style={styles.bulletText}>{b.text}</Text>
              </View>
            ))}
          </View>
        ))}
        {locale === 'en' ? (
          <Text style={{ marginTop: 16, fontSize: 8, color: '#555' }}>
            English export · section headings use Latin labels above; narrative bullets remain as edited
            (bilingual placeholder).
          </Text>
        ) : null}
      </Page>
    </Document>
  );
}

function labelForSection(type: string): string {
  switch (type) {
    case 'experience':
      return 'EXPERIENCE';
    case 'project':
      return 'PROJECTS';
    case 'skill':
      return 'SKILLS';
    case 'education':
      return 'EDUCATION';
    default:
      return type.toUpperCase();
  }
}

export async function renderResumePdf(input: RenderInput): Promise<Buffer> {
  const doc = <ResumeDocument {...input} />;
  const stream = await pdf(doc).toBuffer();
  return await streamToBuffer(stream);
}

async function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];
  return new Promise((resolve, reject) => {
    stream.on('data', (c: Buffer) => chunks.push(c));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
  });
}
