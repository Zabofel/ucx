import { ParserToken, UnrealClass } from "../../parser";
import { UnrealClassVariable } from "../../parser/ast";
import { AstBasedLinter } from "../AstBasedLinter";
import { LintResult } from "../LintResult";

export class RedundantDefaultValue implements AstBasedLinter
{
    lint(uc: UnrealClass): LintResult[] | null 
    {
        const vars = this.getDeclaredVariables(uc);

        let results: LintResult[] | null = null;

        for (const defaultProp of uc.defaultProperties){
            // An indexed default can allocate an element in a dynamic array.
            if (!defaultProp.name || defaultProp.arrayIndex) {
                continue;
            }
            const value = defaultProp.value;            
            const variable = vars[defaultProp.name.textLower];
            if (!variable || !value || !('text' in value)){
                continue;
            }
            const type = variable.type?.textLower ?? '';
            
            if (this.isDefaultValueUseless(value, type)){
                if (results == null){
                    results = [];
                }
                const next = uc.tokens[value.index + 1];
                const last = next?.line === value.line && next.text === ';' ? next : value;
                results.push({ 
                    fixedText: '',
                    line: defaultProp.name.line,
                    position: defaultProp.name.position,
                    length: last.position + last.text.length - defaultProp.name.position,
                    message: 'Default value is redundant and has no effect',
                });
            }
        }
        return results;
    }

    isDefaultValueUseless(value: ParserToken, type: string): boolean {
        switch (type){
        case 'string': return value.text === '""';
        case 'int': return Number.parseInt(value.text) === 0;
        case 'float': return Number.parseFloat(value.text) === 0;
        case 'bool': return value.textLower === 'false';
        default: return value.textLower === 'none';
        }
    }

    private getDeclaredVariables(uc: UnrealClass): Record<string, UnrealClassVariable> 
    {
        let vars: Record<string, UnrealClassVariable> = {};
        for (const variable of uc.variables)
        {
            if (!variable.name){
                continue;
            }
            vars[variable.name.textLower] = variable;
        }
        return vars;
    }
}
