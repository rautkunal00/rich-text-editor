import { normalizeTextAlign } from './normalizeValues';

export const alignmentAttributes = {
    textAlign: {
        default: null,
        parseHTML: (element: HTMLElement) => {
            return normalizeTextAlign(element.style.textAlign);
        },
        renderHTML: (attributes: Record<string, any>) => {
            const value = normalizeTextAlign(attributes.textAlign);
            if (!value) return {};
            return {
                style: `text-align: ${value}`,
            };
        },
    },
};
