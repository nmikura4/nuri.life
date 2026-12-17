import ChatInterface from './ChatInterface';
import GlassCard from '../UI/GlassCard';

const AICoachView = () => {
  return (
    <GlassCard className="ai-page">
      <ChatInterface isPopup={false} />
    </GlassCard>
  );
};

export default AICoachView;
