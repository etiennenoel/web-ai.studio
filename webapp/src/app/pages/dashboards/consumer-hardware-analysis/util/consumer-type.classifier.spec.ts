import {ConsumerTypeEnum} from '../enums/consumer-type.enum';
import {HardwareSegmentEnum} from '../enums/hardware-segment.enum';
import {ConsumerTypeClassifier} from './consumer-type.classifier';

describe('ConsumerTypeClassifier', () => {

  it('separates base Apple laptops from PC laptops and Pro/Ultra tiers (including 2026 silicon)', () => {
    expect(ConsumerTypeClassifier.classify('M4', HardwareSegmentEnum.AppleSoc))
      .toBe(ConsumerTypeEnum.AppleLaptop);
    expect(ConsumerTypeClassifier.classify('M6', HardwareSegmentEnum.AppleSoc))
      .toBe(ConsumerTypeEnum.AppleLaptop);
    expect(ConsumerTypeClassifier.classify('M5 Max', HardwareSegmentEnum.AppleSoc))
      .toBe(ConsumerTypeEnum.ProLaptop);
    expect(ConsumerTypeClassifier.classify('M5 Ultra', HardwareSegmentEnum.AppleSoc))
      .toBe(ConsumerTypeEnum.AppleDesktop);
    expect(ConsumerTypeClassifier.classify('Core Ultra Series 3 (Panther Lake)', HardwareSegmentEnum.CpuIntegrated))
      .toBe(ConsumerTypeEnum.MainstreamLaptop);
    expect(ConsumerTypeClassifier.classify('Snapdragon X2 Elite', HardwareSegmentEnum.CpuIntegrated))
      .toBe(ConsumerTypeEnum.MainstreamLaptop);
    expect(ConsumerTypeClassifier.classify('MacBook Pro 13" 2018', HardwareSegmentEnum.CpuIntegrated))
      .toBe(ConsumerTypeEnum.MainstreamLaptop);
  });

  it('classifies discrete GPUs, desktop CPUs, mini AI desktops and edge devices', () => {
    expect(ConsumerTypeClassifier.classify('RTX 5090', HardwareSegmentEnum.DiscreteGpu))
      .toBe(ConsumerTypeEnum.FlagshipGraphicsCard);
    expect(ConsumerTypeClassifier.classify('RX 9060 XT 16GB', HardwareSegmentEnum.DiscreteGpu))
      .toBe(ConsumerTypeEnum.MidRangeGraphicsCard);
    expect(ConsumerTypeClassifier.classify('NVIDIA DGX Spark', HardwareSegmentEnum.CpuIntegrated))
      .toBe(ConsumerTypeEnum.MiniAiDesktop);
    expect(ConsumerTypeClassifier.classify('Ryzen 9 9950X (desktop)', HardwareSegmentEnum.CpuIntegrated))
      .toBe(ConsumerTypeEnum.DesktopCpu);
    expect(ConsumerTypeClassifier.classify('iPhone 18 Pro (phone)', HardwareSegmentEnum.Edge))
      .toBe(ConsumerTypeEnum.BoardOrPhone);
    expect(ConsumerTypeClassifier.classify('Pixel 11 Pro (phone)', HardwareSegmentEnum.Edge))
      .toBe(ConsumerTypeEnum.BoardOrPhone);
  });
});
