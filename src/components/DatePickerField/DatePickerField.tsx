import React from 'react';
import { Form, DatePicker } from 'antd';
import type { DatePickerProps } from 'antd';
import type { Rule } from 'antd/es/form';

export interface DatePickerFieldProps {
    name: string;
    label?: string;
    rules?: Rule[];
    placeholder?: string;
    allowClear?: boolean;
    disabled?: boolean;
    disabledDate?: DatePickerProps['disabledDate'];
    format?: DatePickerProps['format'];
}

const DatePickerField: React.FC<DatePickerFieldProps> = ({
    name,
    label,
    rules,
    format = 'YYYY-MM-DD',
    ...datePickerProps
}) => {
    return (
        <Form.Item
            name={name}
            label={label}
            rules={rules}
            labelCol={{ style: { paddingBottom: 1 } }}
        >
            <DatePicker style={{ width: '100%' }} format={format} {...datePickerProps} />
        </Form.Item>
    );
};

export default DatePickerField;
