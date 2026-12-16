import React from 'react';
import { createRoot } from 'react-dom/client';
import TiltedCard from './TiltedCard/TiltedCard.jsx';

const starters = [
  {
    mode: 'code',
    prompt: 'Help me build or debug a project. Here is what I want: ',
    icon: '⌘',
    title: 'Build something',
    detail: 'Turn an idea into working code'
  },
  {
    mode: 'research',
    prompt: 'Research this topic with reliable sources and cite your findings: ',
    icon: '◎',
    title: 'Research a topic',
    detail: 'Find evidence and compare sources'
  },
  {
    mode: 'chat',
    prompt: 'Help me write or improve this. Keep the tone clear and natural: ',
    icon: '✎',
    title: 'Write or refine',
    detail: 'Shape a draft into a clear answer'
  },
  {
    mode: 'chat',
    prompt: 'Explain this clearly, then give me a practical example: ',
    icon: '↗',
    title: 'Understand something',
    detail: 'Learn with clear examples'
  }
];

function StarterCards() {
  return starters.map((starter, index) => (
    <TiltedCard
      key={starter.title}
      className="jarvis-tilted-card"
      containerWidth="100%"
      containerHeight="84px"
      imageWidth="100%"
      imageHeight="84px"
      rotateAmplitude={9}
      scaleOnHover={1.035}
      smoothness={0.72}
      glare={0.55}
      shadow={0.42}
      parallax={0.7}
      gyroscope={false}
      showTooltip={false}
      intro
      introDelay={index * 75}
    >
      <button
        className="jarvis-starter"
        type="button"
        data-mode={starter.mode}
        data-prompt={starter.prompt}
        aria-label={starter.title + ': ' + starter.detail}
      >
        <span className="starter-icon" aria-hidden="true">{starter.icon}</span>
        <span>
          <b>{starter.title}</b>
          <small>{starter.detail}</small>
        </span>
      </button>
    </TiltedCard>
  ));
}

const mount = document.getElementById('starterGrid');
if (mount) createRoot(mount).render(<StarterCards />);
