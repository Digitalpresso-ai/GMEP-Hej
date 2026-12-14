import {
  duesSettingsOptionalFieldNames,
  type DuesPayment,
  type DuesRepository,
  type DuesSettings,
  type YearMonth,
} from '@gmep-hej/core';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Database } from '../database';
import { duesPayments, duesSettings, duesSettingsRowId } from '../schema';

type SettingsRow = typeof duesSettings.$inferSelect;
type SettingsInsert = typeof duesSettings.$inferInsert;

export class DrizzleDuesRepository implements DuesRepository {
  constructor(private readonly db: Database) {}

  async findSettings(): Promise<DuesSettings | null> {
    const [row] = await this.db.select().from(duesSettings).where(eq(duesSettings.id, duesSettingsRowId));
    return row ? toSettings(row) : null;
  }

  async saveSettings(settings: DuesSettings): Promise<void> {
    const changes: Omit<SettingsInsert, 'id'> = {
      monthlyAmountWon: settings.monthlyAmountWon,
      updatedAt: settings.updatedAt,
      updatedBy: settings.updatedBy,
    };
    for (const key of duesSettingsOptionalFieldNames) changes[key] = settings[key] ?? null;
    await this.db
      .insert(duesSettings)
      .values({ id: duesSettingsRowId, ...changes })
      .onConflictDoUpdate({ target: duesSettings.id, set: changes });
  }

  listPayments(month: YearMonth): Promise<DuesPayment[]> {
    return this.db
      .select()
      .from(duesPayments)
      .where(eq(duesPayments.month, month))
      .orderBy(asc(duesPayments.paidAt), sql`${duesPayments.id} collate "C"`);
  }

  async findPayment(month: YearMonth, memberId: string): Promise<DuesPayment | null> {
    const [row] = await this.db
      .select()
      .from(duesPayments)
      .where(and(eq(duesPayments.month, month), eq(duesPayments.memberId, memberId)));
    return row ?? null;
  }

  async markPaid(payment: DuesPayment): Promise<void> {
    await this.db
      .insert(duesPayments)
      .values({ ...payment })
      .onConflictDoNothing({ target: [duesPayments.month, duesPayments.memberId] });
  }

  async unmarkPaid(month: YearMonth, memberId: string): Promise<void> {
    await this.db.delete(duesPayments).where(and(eq(duesPayments.month, month), eq(duesPayments.memberId, memberId)));
  }
}

function toSettings(row: SettingsRow): DuesSettings {
  const settings: DuesSettings = {
    monthlyAmountWon: row.monthlyAmountWon,
    updatedAt: row.updatedAt,
    updatedBy: row.updatedBy,
  };
  for (const key of duesSettingsOptionalFieldNames) {
    const value = row[key];
    if (value !== null) settings[key] = value;
  }
  return settings;
}
