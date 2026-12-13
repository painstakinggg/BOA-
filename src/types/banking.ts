export type UserRole = 'customer' | 'admin';

export type AccountType = 'Credit Card' | 'Savings' | 'Checking';

export type PaymentStatus = 'Scheduled' | 'Completed' | 'Cancelled' | 'Failed';

export type NotificationCategory =
  | 'Account'
  | 'Transfer'
  | 'Payment'
  | 'Deposit'
  | 'Security'
  | 'Announcement';

export interface UserProfile {
  id: number;
  email: string;
  username: string;
  fullName: string;
  greetingName: string;
  phone: string;
  addressLine: string;
  city: string;
  state: string;
  postalCode: string;
  role: UserRole;
  membershipTier: string;
  twoFactorEnabled: boolean;
  paperlessStatements: boolean;
  loginAlerts: boolean;
  notifyTransfers: boolean;
  notifyBillPay: boolean;
  notifyDeposits: boolean;
  notifySecurity: boolean;
  createdAt: string;
}

export interface BankAccount {
  id: number;
  userId: number;
  institutionName: string;
  accountType: AccountType;
  nickname: string;
  maskedNumber: string;
  availableBalance: number;
  currentBalance: number;
  creditLimit: number | null;
  apyOrApr: string;
  status: 'Active' | 'Frozen' | 'Closed';
  createdAt: string;
}

export interface TransactionRecord {
  id: number;
  accountId: number;
  accountNickname?: string;
  recipientName?: string;
  accountMaskedNumber?: string;
  userId: number;
  txType: string;
  category: string;
  merchantOrTitle: string;
  description: string;
  amount: number;
  direction: 'debit' | 'credit';
  status: string;
  balanceAfter: number;
  referenceCode: string;
  isSimulated: boolean;
  occurredAt: string;
}

export interface Recipient {
  id: number;
  userId: number;
  name: string;
  email: string;
  phone: string;
  bankName: string;
  accountEnding: string;
  isZelleEnrolled: boolean;
  createdAt: string;
}

export interface TransferRecord {
  id: number;
  userId: number;
  sourceAccountId: number;
  sourceAccountName?: string;
  destinationAccountId: number | null;
  destinationAccountName?: string;
  recipientId: number | null;
  recipientName?: string;
  transferKind: 'internal' | 'zelle';
  amount: number;
  memo: string;
  status: string;
  referenceCode: string;
  createdAt: string;
}

export interface Biller {
  id: number;
  userId: number;
  name: string;
  category: string;
  accountNumberMasked: string;
  defaultAmount: number;
  autoPayEnabled: boolean;
  dueDay: number;
  createdAt: string;
}

export interface BillPayment {
  id: number;
  userId: number;
  billerId: number;
  billerName: string;
  accountId: number;
  accountName?: string;
  amount: number;
  scheduledDate: string;
  memo: string;
  status: PaymentStatus;
  referenceCode: string;
  createdAt: string;
}

export interface CheckDeposit {
  id: number;
  userId: number;
  accountId: number;
  accountName?: string;
  amount: number;
  checkNumber: string;
  frontImageData: string;
  backImageData: string;
  status: string;
  referenceCode: string;
  createdAt: string;
}

export interface BankNotification {
  id: number;
  userId: number;
  category: NotificationCategory;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface BankingProduct {
  id: number;
  category: string;
  name: string;
  tagline: string;
  description: string;
  benefits: string[];
  features: string[];
  eligibility: string;
  rateLabel: string;
  annualFee: string;
  cartPrice: number;
  isFeatured: boolean;
}

export interface CartItem {
  id: number;
  userId: number;
  productId: number;
  quantity: number;
  product: BankingProduct;
}

export interface RewardEvent {
  id: number;
  userId: number;
  title: string;
  pointsDelta: number;
  eventType: 'Earned' | 'Redeemed' | 'Bonus';
  occurredAt: string;
}

export interface RewardsSummary {
  pointsBalance: number;
  cashValue: number;
  tier: string;
  nextTier: string;
  pointsToNextTier: number;
  benefits: string[];
  history: RewardEvent[];
}

export interface StatementRecord {
  id: number;
  userId: number;
  accountId: number;
  accountNickname: string;
  maskedNumber: string;
  periodLabel: string;
  statementDate: string;
  openingBalance: number;
  closingBalance: number;
  totalCredits: number;
  totalDebits: number;
}

export interface AuditLogRecord {
  id: number;
  actorUserId: number | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

export interface ProductApplication {
  id: number;
  userId: number;
  productId: number | null;
  productName: string;
  accountType: string;
  nickname: string;
  initialDeposit: number;
  status: string;
  referenceCode: string;
  createdAt: string;
}
