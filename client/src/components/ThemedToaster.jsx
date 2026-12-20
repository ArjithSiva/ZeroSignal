import { Toaster } from 'sonner';
import { useTheme } from '../lib/theme.js';

export default function ThemedToaster() {
  const { resolved } = useTheme();
  return <Toaster theme={resolved} position="top-right" richColors closeButton />;
}
