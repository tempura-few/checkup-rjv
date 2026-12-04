import { Document, Font, Page, StyleSheet, Text as PdfText, View } from "@react-pdf/renderer";
import { Children, type ComponentProps, type PropsWithChildren } from "react";
import { cellText, columnLabel, type buildCompanyReport } from "./company-report";

const fontFamily = "Company Report Noto Sans Thai";

export function registerCompanyPdfFonts(directory: string) {
  if (Font.getRegisteredFontFamilies().includes(fontFamily)) return;
  Font.register({
    family: fontFamily,
    fonts: [
      { src: `${directory}/NotoSansThai-Regular.ttf`, fontWeight: 400 },
      { src: `${directory}/NotoSansThai-Bold.ttf`, fontWeight: 700 },
    ],
  });
}

const number = new Intl.NumberFormat("th-TH");
const percent = new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const thaiWords = new Intl.Segmenter("th", { granularity: "word" });
const styles = StyleSheet.create({
  page: { fontFamily, fontSize: 9, color: "#172b42", paddingHorizontal: 34, paddingTop: 148, paddingBottom: 40 },
  cover: { fontFamily, paddingHorizontal: 60, alignItems: "center", justifyContent: "center", color: "#172b42" },
  brand: { fontSize: 17, fontWeight: 700, color: "#1259bd", marginBottom: 30 },
  coverTitle: { fontSize: 25, fontWeight: 700, textAlign: "center", marginBottom: 12 },
  coverCompany: { fontSize: 16, fontWeight: 700, textAlign: "center", marginBottom: 8 },
  coverMeta: { fontSize: 11, textAlign: "center", marginBottom: 4 },
  top: { position: "absolute", top: 32, left: 34, right: 34 },
  title: { fontSize: 15, fontWeight: 700, color: "#123d6e", marginBottom: 4 },
  scope: { fontSize: 9, marginBottom: 7 },
  row: { flexDirection: "row", borderBottom: "0.5pt solid #cbd5e1" },
  headerRow: { flexDirection: "row", backgroundColor: "#e0edf8", borderBottom: "0.5pt solid #8ba8c3", fontWeight: 700, fontSize: 8 },
  cell: { paddingHorizontal: 5, paddingVertical: 5, lineHeight: 1.25 },
  index: { width: "8%", textAlign: "center" },
  name: { width: "23%" },
  hn: { width: "13%", textAlign: "center" },
  measure: { flexBasis: 0, flexGrow: 1, textAlign: "center" },
  summaryLabel: { flexBasis: 0, flexGrow: 1 },
  count: { width: "12%", textAlign: "center" },
  percentage: { width: "17%", textAlign: "center" },
  abnormal: { color: "#9e2f2f", fontWeight: 700, backgroundColor: "#fdf2f2" },
  note: { marginTop: 10, fontSize: 8, color: "#475569" },
  footer: { position: "absolute", bottom: 18, left: 34, right: 34, textAlign: "right", fontSize: 8, color: "#475569" },
});

type Report = ReturnType<typeof buildCompanyReport>;

export default function CompanyReportPdf({
  companyName,
  scope,
  people,
  sections,
  summary,
}: Pick<Report, "people" | "sections" | "summary"> & { companyName: string; scope: string }) {
  const context = `${companyName} · ${scope}`;
  return (
    <Document title={`สรุปผลตรวจสุขภาพประจำปี - ${companyName}`} language="th">
      <Page size="A4" style={styles.cover}>
        <Text style={styles.brand}>โรงพยาบาลราชเวช เชียงใหม่</Text>
        <Text style={styles.coverTitle}>สรุปผลตรวจสุขภาพประจำปี</Text>
        <Text style={styles.coverCompany}>{companyName}</Text>
        <Text style={styles.coverMeta}>{scope}</Text>
        <Text style={styles.coverMeta}>ผู้เข้ารับการตรวจในรายงาน {number.format(people.length)} คน</Text>
      </Page>
      <Page size="A4" style={styles.page}>
        <View fixed style={styles.top}>
          <Text style={styles.title}>สรุปภาพรวมผลตรวจสุขภาพ</Text>
          <Text style={styles.scope}>{context}</Text>
          <View style={styles.headerRow}>
            <Text style={[styles.cell, styles.index]}>ลำดับ</Text>
            <Text style={[styles.cell, styles.summaryLabel]}>รายการ</Text>
            <Text style={[styles.cell, styles.count]}>จำนวนตรวจ</Text>
            <Text style={[styles.cell, styles.count]}>ปกติ</Text>
            <Text style={[styles.cell, styles.count]}>ผิดปกติ</Text>
            <Text style={[styles.cell, styles.percentage]}>ร้อยละผิดปกติ</Text>
          </View>
        </View>
        {summary.map((row, index) => (
          <View key={row.key} style={styles.row} wrap={false}>
            <Text style={[styles.cell, styles.index]}>{index + 1}</Text>
            <Text style={[styles.cell, styles.summaryLabel]}>{row.label}</Text>
            <Text style={[styles.cell, styles.count]}>{number.format(row.tested)}</Text>
            <Text style={[styles.cell, styles.count]}>{number.format(row.normal)}</Text>
            <Text style={[styles.cell, styles.count]}>{number.format(row.abnormal)}</Text>
            <Text style={[styles.cell, styles.percentage]}>{percent.format(row.percent)}%</Text>
          </View>
        ))}
        <Text style={styles.note}>ร้อยละคำนวณจากผู้ที่มีผลในรายการนั้น รวมผลก้ำกึ่งในยอดผิดปกติ</Text>
        <PageNumber />
      </Page>
      {sections.map(({ title, columns }) => (
        <Page key={columns[0].key} size="A4" style={styles.page}>
          <EmployeeHeading context={context} title={title} labels={columns.map(columnLabel)} />
          {people.map(({ visit, name, cells }, index) => (
            <View key={visit.id} style={styles.row} wrap={false}>
              <EmployeeIdentity index={index} hn={visit.hn} name={name} />
              {columns.map((column) => {
                const cell = cells.get(column.key);
                const emphasis = cell && cell.flag !== "normal" ? [styles.abnormal] : [];
                return <Text key={column.key} style={[styles.cell, styles.measure, ...emphasis]}>{cellText(cell, column)}</Text>;
              })}
            </View>
          ))}
          <Text style={styles.note}>— หมายถึง ไม่มีผลตรวจในรายการนี้</Text>
          <PageNumber />
        </Page>
      ))}
      <Page size="A4" style={styles.page}>
        <EmployeeHeading context={context} title="แพทย์ผู้ตรวจและความเห็นแพทย์" labels={["แพทย์", "ความเห็นแพทย์"]} />
        {people.map(({ visit, name }, index) => (
          <View key={visit.id} style={styles.row}>
            <EmployeeIdentity index={index} hn={visit.hn} name={name} />
            <Text style={[styles.cell, styles.measure]}>{visit.doctor || "—"}</Text>
            <Text style={[styles.cell, styles.summaryLabel]}>{visit.review?.note?.trim() || "—"}</Text>
          </View>
        ))}
        <PageNumber />
      </Page>
    </Document>
  );
}

function EmployeeHeading({ title, context, labels }: { title: string; context: string; labels: string[] }) {
  return (
    <View fixed style={styles.top}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.scope}>{context}</Text>
      <View style={styles.headerRow}>
        <Text style={[styles.cell, styles.index]}>ลำดับ</Text>
        <Text style={[styles.cell, styles.name]}>ชื่อ-นามสกุล</Text>
        <Text style={[styles.cell, styles.hn]}>เลข รพ.</Text>
        {labels.map((label, index) => <Text key={index} style={[styles.cell, styles.measure]}>{label}</Text>)}
      </View>
    </View>
  );
}

function EmployeeIdentity({ index, hn, name }: { index: number; hn: string; name: string }) {
  return (
    <>
      <Text style={[styles.cell, styles.index]}>{index + 1}</Text>
      <Text style={[styles.cell, styles.name]}>{name}</Text>
      <Text style={[styles.cell, styles.hn]}>{hn}</Text>
    </>
  );
}

function PageNumber() {
  return <Text fixed style={styles.footer} render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />;
}

function Text({ children, ...props }: PropsWithChildren<ComponentProps<typeof PdfText>>) {
  // Expand sara am before shaping so the PDF renderer keeps the final Thai glyphs.
  return (
    <PdfText {...props} hyphenationCallback={(word) => Array.from(thaiWords.segment(word), ({ segment }) => segment)}>
      {Children.map(children, (child) => typeof child === "string"
        ? child.replace(/([\u0e48-\u0e4b]?)\u0e33/g, "\u0e4d$1\u0e32")
        : child)}
    </PdfText>
  );
}
