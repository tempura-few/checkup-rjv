import "dotenv/config";
import { PrismaClient } from "../lib/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { DEFAULT_TOPICS, itemKey } from "../lib/report-template";
import bcrypt from "bcryptjs";
import {
  COMPANIES,
  CUSTOMERS,
  SEED_TRANSACTIONS,
  generateResults,
  type Transaction as SeedTxn,
} from "../lib/data";
import { defaultMapping } from "../lib/mapping";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("seed: เริ่มล้างข้อมูลเก่า…");
  // ลบตามลำดับ FK (idempotent — รันซ้ำได้)
  await prisma.auditLog.deleteMany();
  await prisma.signature.deleteMany();
  await prisma.review.deleteMany();
  await prisma.labResult.deleteMany();
  await prisma.transaction.deleteMany();
  await prisma.user.deleteMany();
  await prisma.doctor.deleteMany();
  await prisma.preoMap.deleteMany();
  await prisma.resultTopic.deleteMany();
  await prisma.item.deleteMany();
  await prisma.connectionSetting.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.company.deleteMany();

  const cfg = defaultMapping();

  console.log("seed: companies/customers…");
  await prisma.company.createMany({ data: COMPANIES.map((c) => ({ id: c.id, name: c.name })) });
  await prisma.customer.createMany({
    data: CUSTOMERS.map((c) => ({
      hn: c.hn,
      name: c.name,
      gender: c.gender,
      age: c.age,
      phone: c.phone,
      organizeId: c.organizeId ?? null,
      companyId: c.companyId ?? null,
    })),
  });

  console.log("seed: master data (units/connection) + หัวข้อผลสรุป…");
  await seedResultTopics();
  await prisma.connectionSetting.create({
    data: {
      id: 1,
      type: cfg.connection.type,
      host: cfg.connection.host,
      database: cfg.connection.database,
      note: cfg.connection.note,
    },
  });

  console.log("seed: doctors + users…");
  const hash = (pw: string) => bcrypt.hashSync(pw, 10);
  for (const d of cfg.doctors) {
    const doc = await prisma.doctor.create({
      data: { id: `doc-${d.username ?? d.name}`, name: d.name, license: d.license, sign: d.sign ?? null },
    });
    if (d.username && d.password) {
      await prisma.user.create({
        data: {
          role: "DOCTOR",
          name: d.name,
          username: d.username,
          passwordHash: hash(d.password),
          doctorId: doc.id,
        },
      });
    }
  }
  await prisma.user.createMany({
    data: [
      { role: "ADMIN", name: "ผู้ดูแลระบบ", username: "admin", passwordHash: hash("admin123") },
      { role: "STAFF", name: "เจ้าหน้าที่หน้างาน", username: "staff", passwordHash: hash("staff123") },
    ],
  });

  console.log("seed: transactions + results + signatures…");
  for (const t of SEED_TRANSACTIONS as SeedTxn[]) {
    const results = t.results.length ? t.results : generateResults(t.id, t.packageId);
    const created = await prisma.transaction.create({
      data: {
        id: t.id,
        date: t.date,
        txn: t.txn,
        hn: t.hn,
        customerHn: t.hn,
        packageId: t.packageId,
        customerType: t.customerType === "บริษัท" ? "company" : "individual",
        companyId: t.companyId ?? null,
        step: t.step,
        doctorName: t.doctor ?? null,
        checks: t.checks ?? undefined,
      },
    });
    await prisma.labResult.createMany({
      data: results.map((r) => ({
        transactionId: created.id,
        group: r.group,
        item: r.item,
        value: r.value,
        unit: r.unit,
        ref: r.ref,
        flag: r.flag,
      })),
    });
    if (t.signStaff) {
      await prisma.signature.create({
        data: {
          transactionId: created.id,
          who: "staff",
          signerName: "สมศรี เจ้าหน้าที่ LAB",
          dataUrl: t.signStaff,
          hash: "seed",
        },
      });
    }
    if (t.signDoctor && t.doctor) {
      await prisma.signature.create({
        data: {
          transactionId: created.id,
          who: "doctor",
          signerName: t.doctor,
          dataUrl: t.signDoctor,
          hash: "seed",
        },
      });
    }
    if (["signed", "issued"].includes(t.step)) {
      const abn = results.filter((r) => r.flag !== "normal").map((r) => r.item);
      await prisma.review.create({
        data: {
          transactionId: created.id,
          acks: Object.fromEntries(abn.map((i) => [i, true])),
          note: t.review?.note ?? "",
          reviewedAt: new Date(),
        },
      });
    }
  }

  const counts = {
    companies: await prisma.company.count(),
    customers: await prisma.customer.count(),
    topics: await prisma.resultTopic.count(),
    items: await prisma.item.count(),
    users: await prisma.user.count(),
    transactions: await prisma.transaction.count(),
    labResults: await prisma.labResult.count(),
  };
  console.log("seed เสร็จ:", counts);
}

async function seedResultTopics() {
  for (const [sort, topic] of DEFAULT_TOPICS.entries()) {
    await prisma.resultTopic.create({
      data: {
        name: topic.name,
        sort,
        items: {
          create: topic.items.map((item, position) => {
            const identity = itemKey(item);
            return {
              sort: position,
              item: { connectOrCreate: { where: { identity }, create: { ...item, identity } } },
            };
          }),
        },
      },
    });
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
