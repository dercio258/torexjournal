import React from 'react';
import { BeginnerGuideTour } from './BeginnerGuideTour';

interface BeginnerGuideDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    onReplayOnboarding?: () => void;
}

export const BeginnerGuideDrawer: React.FC<BeginnerGuideDrawerProps> = ({ isOpen, onClose }) => (
    <BeginnerGuideTour isOpen={isOpen} onClose={onClose} />
);
