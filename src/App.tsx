import { MotionConfig } from 'framer-motion';
import { AppShell } from './components/layout/AppShell';

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppShell />
    </MotionConfig>
  );
}
