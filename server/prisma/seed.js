// 嘉州文脉二期：数据迁移脚本（一期静态 JSON -> 数据库）
// 运行：npm run db:seed  （由 prisma 在 server/ 目录执行，cwd=server）
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import fs from 'fs'
import path from 'path'

const prisma = new PrismaClient()
const DATA_DIR = path.resolve(process.cwd(), '..', 'src', 'data')

const load = (f) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'))
const nullish = (v) => (v === undefined ? null : v)
const jStr = (v) => JSON.stringify(v ?? [])
const jStrSafe = (v) =>
  v === undefined
    ? null
    : Array.isArray(v)
      ? JSON.stringify(v)
      : typeof v === 'string'
        ? v
        : JSON.stringify(v)

async function main() {
  console.log('[seed] 读取一期数据并开始迁移…')

  // 幂等：清空现有数据（这些表无外键约束，顺序无关）
  await prisma.submission.deleteMany()
  await prisma.quiz.deleteMany()
  await prisma.route.deleteMany()
  await prisma.timeline.deleteMany()
  await prisma.food.deleteMany()
  await prisma.scenic.deleteMany()
  await prisma.custom.deleteMany()
  await prisma.figure.deleteMany()
  await prisma.heritage.deleteMany()
  await prisma.relic.deleteMany()
  await prisma.county.deleteMany()
  await prisma.user.deleteMany()

  const counties = load('counties.json')
  const relics = load('relics.json')
  const heritage = load('heritage.json')
  const figures = load('figures.json')
  const customs = load('customs.json')
  const scenic = load('scenic.json')
  const foods = load('foods.json')
  const timeline = load('timeline.json')
  const routes = load('routes.json')
  const quiz = load('quiz.json')

  await prisma.county.createMany({
    data: counties.map((c) => ({
      id: c.id,
      name: c.name,
      intro: c.intro,
      history: c.history,
      notables: jStr(c.notables),
      tags: jStr(c.tags),
      lat: nullish(c.lat),
      lng: nullish(c.lng),
      source: nullish(c.source),
      sourceName: nullish(c.sourceName),
    })),
  })

  await prisma.relic.createMany({
    data: relics.map((r) => ({
      id: r.id,
      county: r.county,
      name: r.name,
      level: nullish(r.level),
      lat: nullish(r.lat),
      lng: nullish(r.lng),
      desc: r.desc,
      source: r.source,
      images: jStr(r.images),
      imageNote: nullish(r.imageNote),
    })),
  })

  await prisma.heritage.createMany({
    data: heritage.map((h) => ({
      id: h.id,
      county: h.county,
      name: h.name,
      level: nullish(h.level),
      lat: nullish(h.lat),
      lng: nullish(h.lng),
      inheritor: nullish(h.inheritor),
      craft: nullish(h.craft),
      desc: h.desc,
      source: h.source,
      images: jStr(h.images),
      imageNote: nullish(h.imageNote),
    })),
  })

  await prisma.figure.createMany({
    data: figures.map((f) => ({
      id: f.id,
      county: f.county,
      name: f.name,
      dynasty: nullish(f.dynasty),
      years: nullish(f.years),
      title: nullish(f.title),
      desc: f.desc,
      story: nullish(f.story),
      image: nullish(f.image),
      source: f.source,
      imageNote: nullish(f.imageNote),
    })),
  })

  await prisma.custom.createMany({
    data: customs.map((c) => ({
      id: c.id,
      county: c.county,
      name: c.name,
      time: nullish(c.time),
      category: nullish(c.category),
      desc: c.desc,
      activity: nullish(c.activity),
      image: nullish(c.image),
      source: c.source,
      imageNote: nullish(c.imageNote),
    })),
  })

  await prisma.scenic.createMany({
    data: scenic.map((s) => ({
      id: s.id,
      county: s.county,
      name: s.name,
      grade: nullish(s.grade),
      category: nullish(s.category),
      ticket: nullish(s.ticket),
      highlight: nullish(s.highlight),
      desc: s.desc,
      image: nullish(s.image),
      source: s.source,
      lat: nullish(s.lat),
      lng: nullish(s.lng),
      imageNote: nullish(s.imageNote),
    })),
  })

  await prisma.food.createMany({
    data: foods.map((f) => ({
      id: f.id,
      county: f.county,
      name: f.name,
      category: nullish(f.category),
      taste: nullish(f.taste),
      desc: f.desc,
      image: nullish(f.image),
      source: f.source,
      imageNote: nullish(f.imageNote),
    })),
  })

  // timeline 无 id，逐条 insert 让 DB 生成 uuid
  for (const t of timeline) {
    await prisma.timeline.create({
      data: {
        year: t.year,
        event: t.event,
        county: nullish(t.county),
        source: nullish(t.source),
      },
    })
  }

  await prisma.route.createMany({
    data: routes.map((r) => ({
      id: r.id,
      name: r.name,
      county: nullish(r.county),
      countyName: nullish(r.countyName),
      theme: nullish(r.theme),
      grade: nullish(r.grade),
      duration: nullish(r.duration),
      cover: nullish(r.cover),
      desc: r.desc,
      goals: jStrSafe(r.goals),
      stops: jStr(r.stops),
      source: nullish(r.source),
      sourceName: nullish(r.sourceName),
    })),
  })

  await prisma.quiz.createMany({
    data: quiz.map((q) => ({
      id: q.id,
      route: nullish(q.route),
      county: nullish(q.county),
      q: q.q,
      options: jStr(q.options),
      answer: q.answer,
      explain: nullish(q.explain),
      source: nullish(q.source),
    })),
  })

  // 阶段A 登录演示账号（二期接真微信 OAuth 后移除明文口令）
  // admin 为唯一超级管理员（isSuper），可分配管理号 / 拉黑 / 删除账号
  const adminHash = bcrypt.hashSync('jiazhou2026', 10)
  await prisma.user.createMany({
    data: [
      { username: 'admin', passwordHash: adminHash, role: 'admin', isSuper: true, displayName: '编辑部' },
      { username: 'wenmai', passwordHash: adminHash, role: 'user', isSuper: false, displayName: '文脉用户' },
    ],
  })

  console.log(
    `[seed] 完成：counties ${counties.length}, relics ${relics.length}, heritage ${heritage.length}, figures ${figures.length}, customs ${customs.length}, scenic ${scenic.length}, foods ${foods.length}, timeline ${timeline.length}, routes ${routes.length}, quiz ${quiz.length}, users 2`
  )
}

main()
  .catch((e) => {
    console.error('[seed] 失败:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
