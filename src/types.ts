
export type FigmaNode = any; // Use official Figma REST types if desired
export type Paint = any;
export type Effect = any;
export type TextStyle = any;

export type AssetReason = 'image-fill' | 'vector-node' | 'mask';

export interface AssetRequest {
  nodeId: string;
  format: 'png' | 'svg';
  filename: string;
  scale: number;
  reason: AssetReason;
}

export interface AssetRequestInit {
  nodeId: string;
  nodeName: string;
  format: 'png' | 'svg';
  scale?: number;
  filename?: string;
  reason: AssetReason;
}
