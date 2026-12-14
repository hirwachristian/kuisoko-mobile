import React from 'react';
import { Image } from 'react-native';

interface LogoProps {
  height?: number;
}

// The official circular badge artwork
const Logo: React.FC<LogoProps> = ({ height = 48 }) => (
  <Image source={require('../../assets/logo.png')} style={{ width: height, height }} resizeMode="contain" />
);

export default Logo;
