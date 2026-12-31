export type ID = string;
export type IQD = number; // integer dinars
export type Lang = 'ckb' | 'en';
export type Name = Record<Lang, string>;
export type Role = 'owner' | 'manager' | 'cashier' | 'waiter' | 'kitchen';
export type TableState = 'available' | 'seated' | 'sent' | 'bill_requested';
export type Station = 'kitchen' | 'bar';

export interface Staff { id: ID; name: string; role: Role; pinHash: string; pinSalt: string; active: boolean }
export interface Zone { id: ID; name: Name; sort: number }
export interface DiningTable { id: ID; zoneId: ID; label: string; seats: number; active: boolean }
export interface Category { id: ID; name: Name; sort: number; archived?: boolean }
export interface MenuItem {
  id: ID; categoryId: ID; name: Name; price: IQD; station: Station;
  inStock: boolean; image?: string; archived?: boolean;
}
export interface Modifier { id: ID; name: Name; price: IQD }

export interface OrderItem {
  id: ID; itemId: ID; name: Name; unitPrice: IQD; qty: number;
  modifiers: Modifier[]; note?: string; station: Station;
  sentAt?: string; preparingAt?: string; readyAt?: string; servedAt?: string; voidedAt?: string;
}
export type Discount = { kind: 'amount'; value: IQD } | { kind: 'percent'; bp: number };
export interface Order {
  id: ID; tableId: ID | null; fromTableId?: ID; type: 'dine_in' | 'takeaway';
  status: 'open' | 'paid' | 'merged' | 'cancelled';
  items: OrderItem[]; discount?: Discount; taxBp: number;
  openedAt: string; openedBy: ID; billRequestedAt?: string; closedAt?: string; version: number;
}
export interface Payment { id: ID; orderId: ID; shiftId: ID; method: 'cash' | 'card'; amount: IQD; at: string; by?: ID }
export interface Expense {
  id: ID; category: 'water' | 'electricity' | 'generator' | 'rent' | 'equipment' | 'supplies';
  amount: IQD; date: string; fromDrawer: boolean; shiftId?: ID; receipt?: string; note?: string; createdBy: ID;
}
export interface Shift { id: ID; openedBy: ID; openedAt: string; openingCash: IQD; closedAt?: string; closedBy?: ID; countedCash?: IQD; report?: ZReport }
export interface ZReport {
  openingCash: IQD; cash: IQD; card: IQD; tickets: number; openTables: number; unpaid: number;
  expenses: IQD; drawerExpenses: IQD; expected: IQD;
}
export interface AuditEntry {
  id: ID; at: string; staffId: ID; approvedBy?: ID; action: string;
  tableId?: ID; orderId?: ID; itemName?: string; reason?: string;
}
export interface OutboxOp { opId: ID; type: string; payload: unknown; createdAt: string; attempts: number }
export const isBoss = <T extends { role: Role }>(x: T | undefined): x is T & { role: 'owner' | 'manager' } => x?.role === 'owner' || x?.role === 'manager';
