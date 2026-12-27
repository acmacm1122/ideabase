export type Method = 'kbzpay' | 'wavepay' | 'ayapay';
export type Status = 'pending' | 'approved' | 'rejected';
export interface Profile { id: string; email: string; is_admin: boolean; pass_expires_at: string | null; created_at: string }
export interface IdeaBody { snapshot?: string; costs?: { item: string; amount: string }[]; steps?: string[]; pitfalls?: string[]; md?: string }
export interface Idea {
  id: string; slug: string; title: string; summary: string; capital_range: string; est_profit: string;
  time_needed: string; level_label: string; location_note: string; tags: string[];
  body_json: IdeaBody; category: string; cover_image_url: string | null; status: string; is_sample: boolean; created_at: string;
}
export type IdeaPreview = Omit<Idea, 'body_json'>;
export interface PaymentSubmission {
  id: string; user_id: string; method: Method; txn_ref: string; screenshot_path: string;
  status: Status; admin_note: string | null; created_at: string;
}
