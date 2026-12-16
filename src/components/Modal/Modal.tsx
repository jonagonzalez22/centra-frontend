import { Modal as AntModal } from 'antd';
import type { ModalProps as AntModalProps } from 'antd';
import type { ReactNode } from 'react';

export interface ModalProps {
    open: boolean;
    onClose: () => void;
    title: ReactNode;
    children: ReactNode;
    width?: AntModalProps['width'];
    footer?: React.ReactNode | null;
    loading?: boolean;
    destroyOnClose?: boolean;
    afterOpenChange?: (open: boolean) => void;
    className?: string;
    styles?: AntModalProps['styles'];
}

const Modal: React.FC<ModalProps> = ({
    open,
    onClose,
    title,
    children,
    width = 720,
    footer,
    loading = false,
    destroyOnClose = true,
    afterOpenChange,
    className,
    styles,
}) => {
    return (
        <AntModal
            open={open}
            onCancel={onClose}
            title={title}
            width={width}
            footer={footer}
            destroyOnHidden={destroyOnClose}
            afterOpenChange={afterOpenChange}
            closable={!loading}
            mask={{ closable: !loading }}
            keyboard={!loading}
            centered
            rootClassName={className}
            styles={styles}
        >
            {children}
        </AntModal>
    );
};

export default Modal;
