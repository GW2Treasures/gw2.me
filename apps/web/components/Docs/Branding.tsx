import { Code } from '@/components/Layout/Code';
import { Icon, type IconProp } from '@gw2treasures/ui';
import { FlexRow } from '@gw2treasures/ui/components/Layout/FlexRow';
import { Children, type FC, isValidElement, type ReactNode } from 'react';
import styles from './Branding.module.css';

interface ChildrenProps {
  children?: ReactNode,
}

/** `:::logos` */
export const BrandingLogos: FC<ChildrenProps> = ({ children }) => <FlexRow wrap>{children}</FlexRow>;

interface BrandingLogoProps {
  icon: IconProp,
  color: string,
  background: 'light' | 'dark',
}

/** `::logo{icon="gw2me" color="#b7000d" background="light"}` */
export const BrandingLogo: FC<BrandingLogoProps> = ({ icon, color, background }) => (
  <div className={styles.icon}>
    <div className={background === 'dark' ? styles.iconBoxDark : styles.iconBox}><Icon icon={icon} color={color}/></div>
    <Code inline borderless>{color}</Code>
  </div>
);

/** `::::examples` */
export const BrandingExamples: FC<ChildrenProps> = ({ children }) => <FlexRow wrap>{children}</FlexRow>;

interface BrandingExampleProps extends ChildrenProps {
  type: 'do' | 'dont',
}

/** `:::do` and `:::dont`, the content has to start with an image */
export const BrandingExample: FC<BrandingExampleProps> = ({ type, children }) => {
  // skip the line breaks between the elements
  const [image, ...content] = Children.toArray(children).filter((child) => isValidElement(child));

  return (
    <div className={type === 'do' ? styles.do : styles.dont}>
      {image}
      <div className={styles.label}><Icon icon={type === 'do' ? 'checkmark' : 'cancel'}/> {type === 'do' ? 'Do' : 'Don\'t'}</div>
      {content}
    </div>
  );
};
