export interface Client {
  id: string;
  company: string;
  contact_name: string;
  email: string;
  phone: string;
  address: string;
  ice: string;
  rc: string;
  website: string;
  services: string;
  status: 'active' | 'inactive';
  account_manager_id: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
}
