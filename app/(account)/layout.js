import { WithClerk } from '@/components/clerk';

export default function AccountLayout({ children }) {
  return <WithClerk>{children}</WithClerk>;
}
