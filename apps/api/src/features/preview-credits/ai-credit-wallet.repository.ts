import { randomUUID } from 'node:crypto'
import type { CreditChange, Prisma } from '@prisma/client'
import { AI_CREDIT_CAPACITY, AI_CREDIT_REFILL_MS, changeAiCreditWallet, getRefilledAiCreditWallet } from './ai-credit-wallet-policy.js'

const HISTORY_LIMIT = 50
const amounts = { RECOMMENDATION: -1, PREVIEW: -1, REFUND: 1, REWARD: 1, TEST_REFILL: AI_CREDIT_CAPACITY }

/**
 * 호출자가 같은 사용자의 이용권 잠금을 가진 트랜잭션에서 사용한다.
 * 처음 받는 5개는 시작 잔액이다. 누적된 자동 충전은 조회 시각 대신 각 충전 구간이 끝난 시각으로 기록한다.
 */
export async function readAiCreditWallet(tx: Prisma.TransactionClient, userId: string, now = new Date()) {
  const row = await tx.aiCreditWallet.upsert({ where: { userId }, update: {}, create: { userId, balance: AI_CREDIT_CAPACITY } })
  const wallet = getRefilledAiCreditWallet(row, now)
  if (wallet.balance === row.balance && wallet.refillStartedAt?.getTime() === row.refillStartedAt?.getTime()) {
    return { ...wallet, history: row.history }
  }

  const refills: CreditChange[] = []
  const start = row.refillStartedAt?.getTime()
  if (start !== undefined && row.balance >= 0) {
    for (let balance = row.balance + 1; balance <= wallet.balance; balance++) {
      const createdAt = new Date(start + (balance - row.balance) * AI_CREDIT_REFILL_MS)
      refills.unshift({ id: randomUUID(), kind: 'REFILL', delta: 1, balance, createdAt })
    }
  }
  const history = [...refills, ...row.history].slice(0, HISTORY_LIMIT)
  await tx.aiCreditWallet.update({ where: { userId }, data: { balance: wallet.balance, refillStartedAt: wallet.refillStartedAt, history } })
  return { ...wallet, history }
}

/** 예약·반환·보상과 내역을 한 번에 저장한다. 상한에 도달하면 실제로 더해진 수량만 기록한다. */
export async function changeAiCreditWalletBalance(tx: Prisma.TransactionClient, userId: string, kind: keyof typeof amounts, now = new Date()) {
  const current = await readAiCreditWallet(tx, userId, now)
  const wallet = changeAiCreditWallet(current, amounts[kind], now)
  const delta = wallet.balance - current.balance
  if (!delta) return
  const change = { id: randomUUID(), kind, delta, balance: wallet.balance, createdAt: now }
  const history = [change, ...current.history].slice(0, HISTORY_LIMIT)
  await tx.aiCreditWallet.update({ where: { userId }, data: { balance: wallet.balance, refillStartedAt: wallet.refillStartedAt, history } })
}
