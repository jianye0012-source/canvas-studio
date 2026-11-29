const FILES = import.meta.glob<Record<string, string>>('./*/zh.json', { eager: true, import: 'default' })

export default Object.assign({}, ...Object.values(FILES)) as Record<string, string>
