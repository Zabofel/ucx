import { SemanticClass as C, UcParser } from "..";
import { createEmptyUnrealClassFunction, UnrealClassExpression, UnrealClassFunctionArgument } from "../ast/UnrealClassFunction";
import { Token } from "../types";
import { clearModifiers } from "./parseModifiers";
import { parseNoneState } from "./parseNoneState";
import { parseStatement } from "./parseStatement";
import { resolveExpression } from "./resolveExpression";
import { resolveFunctionModifiers } from "./resolveFunctionModifiers";


export function parseFnBegin(parser: UcParser, token: Token)
{
    const container = parser.currentClassState 
        ? parser.lastState.functions 
        : parser.result.functions;
    const fndecl = {
        ...createEmptyUnrealClassFunction(),
        ...resolveFunctionModifiers(parser),
    };
    switch (token.textLower) {
    case 'preoperator': 
        fndecl.isPreOperator = true;
        fndecl.isOperator = true;
        break;
    case 'postoperator': 
        fndecl.isPostOperator = true;
        fndecl.isOperator = true;
        break;
    case 'operator': 
        fndecl.isOperator = true;
        break;
    case 'event':
        fndecl.isEvent = true;
        break;
    case 'delegate':
        fndecl.isDelegate = true;
        break;
    }
    container.push(fndecl);
    parser.rootFn = parseFnDeclaration;
    token.type = C.Keyword;
    clearModifiers(parser);
}

function parseFnDeclaration(parser: UcParser, token: Token){
    const fn = parser.lastFn;
    if (token.textLower === 'private'){
        token.type = C.Keyword;
        fn.isPrivate = true;
        return;
    }
    if (token.text === '(' && fn.isOperator) {
        // operators may have precedence defined
        parser.rootFn = parseFnPrecedence;
        return;
    }
    parser.rootFn = parseFnParamBeginOrName;
    parseFnParamBeginOrName(parser, token);
}

function parseFnPrecedence(parser: UcParser, token:Token) {
    if (token.text === ')') {
        parser.rootFn = parseFnParamBeginOrName;
        return;
    }
    const fn = parser.lastFn;
    const parsedInt = parseInt(token.text);
    if (isNaN(parsedInt)){
        parser.result.errors.push({ 
            token, message: "Expected number." });
    }
    fn.operatorPrecedence = parsedInt;
    parser.rootFn = parseFnPrecedenceEnd;
}

function parseFnPrecedenceEnd(parser: UcParser, token: Token) {
    if (token.text === ')') {
        parser.rootFn = parseFnParamBeginOrName;
        return;
    }
    else {
        parser.result.errors.push({ 
            token, message: "Expected closing parenthesis."
        });
        parseFnParamBeginOrName(parser, token);
    }
}

function parseFnParamBeginOrName(parser: UcParser, token:Token){
    const fn = parser.lastFn;
    if (token.text === '(') {
        if (!fn.name) parser.result.errors.push({ token, message: 'Expected function name.' });
        const returnTypeTokens = fn.returnTypeTokens ?? [];
        fn.returnType = resolveFunctionType(returnTypeTokens).type;
        if (returnTypeTokens.some(part => part.type === C.GenericArgBegin) &&
            returnTypeTokens[returnTypeTokens.length - 1]?.type !== C.GenericArgEnd) {
            parser.result.errors.push({ token, message: 'Expected ">" after generic return type.' });
        }
        fn.fnArgsFirstToken = token;
        parser.fnArgTokens = [];
        parser.rootFn = parseFnParams;
        return;
    }
    // The last token before the parameters is the name, including symbolic operator names.
    if (fn.name) (fn.returnTypeTokens ??= []).push(fn.name);
    fn.name = token;
    token.type = C.FunctionDeclaration;
}

function parseFnParams(parser: UcParser, token: Token)
{
    const fn = parser.lastFn;
    switch (token.text){
    case ",":
        token.type = C.None;
        fn.fnArgs.push(resolveFnArg(parser, parser.fnArgTokens));
        parser.fnArgTokens = [];
        break;
    case ")":
        if (parser.fnArgTokens.length > 0){
            fn.fnArgs.push(resolveFnArg(parser, parser.fnArgTokens));
        }
        fn.fnArgsLastToken = token;
        parser.rootFn = parseFnAfterParameters;
        break;
    default: 
        parser.fnArgTokens.push(token);
        break;
    }
}

function resolveFunctionType(tokens: Token[]) {
    const genericStart = tokens.findIndex(token => token.text === '<');
    for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];
        switch (token.text) {
        case '.': token.type = C.None; break;
        case '<': token.type = C.GenericArgBegin; break;
        case '>': token.type = C.GenericArgEnd; break;
        default: token.type = tokens[i + 1]?.text === '.' ? C.ClassReference : C.TypeReference;
        }
    }
    return {
        type: tokens[(genericStart === -1 ? tokens.length : genericStart) - 1] ?? null,
        template: genericStart === -1 ? null : tokens[tokens.length - 2] ?? null,
    };
}

function resolveFnArg(parser: UcParser, tokens: Token[]): UnrealClassFunctionArgument {
    if (!tokens.length) {
        throw new Error('Empty function parameter declaration');
    }
    const length = tokens.length;
    const last = length - 1;
    let arrayCount: number|null = null;
    let arrayCountToken: Token|null = null;
    let arrayCountExpression: UnrealClassExpression|Token|null = null;
    if (tokens[last].text === ']') {
        for (let i=last; i>=0; i-=1){
            if (tokens[i].text === '[')
            {
                const expr = tokens.slice(i+1, last);
                tokens = tokens.slice(0, i);
                arrayCountExpression = resolveExpression(expr);
                if ('text' in arrayCountExpression && arrayCountExpression.type === C.LiteralNumber)
                {
                    arrayCountToken = arrayCountExpression;
                    arrayCount = parseInt(arrayCountToken.text);
                }
                break;
            }
        }
        if (!arrayCountExpression){
            parser.result.errors.push({
                message: "Unsupported array count expression",
                token: tokens[last],
            });
        }
    }
    const nameIndex = tokens.length - 1;
    const name = tokens[nameIndex] ?? null;
    let typeStart = nameIndex - 1;
    if (tokens[typeStart]?.text === '>') {
        const genericStart = tokens.findIndex(token => token.text === '<');
        if (genericStart > 0 && genericStart + 1 < typeStart) {
            typeStart = genericStart - 1;
        } else {
            parser.result.errors.push({
                message: "Invalid parameter type declaration.",
                token: tokens[typeStart],
            });
        }
    }
    while (typeStart >= 2 && tokens[typeStart - 1].text === '.') typeStart -= 2;
    const typeTokens = tokens.slice(Math.max(0, typeStart), nameIndex);
    const { type, template } = resolveFunctionType(typeTokens);
    if (name) {
        name.type = C.LocalVariable;
        if (!type) {
            parser.result.errors.push({
                message: 'Function parameter is missing type',
                token: name,
            });
        }
    }
    let isOut = false;
    let isOptional = false;
    let isCoerce = false;
    let isSkip = false;
    for (let i = 0; i < typeStart; i+=1){
        const modifierToken = tokens[i];
        switch(modifierToken.textLower){
        case "out":
            isOut = true;
            modifierToken.type = C.Keyword;
            break;
        case "optional":
            isOptional = true;
            modifierToken.type = C.Keyword;
            break;
        case "coerce":
            isCoerce = true;
            modifierToken.type = C.Keyword;
            break;
        case "skip":
            isSkip = true;
            modifierToken.type = C.Keyword;
            break;
        default:
            parser.result.errors.push({
                message: "Unknown function parameter type modifier.",
                token: modifierToken,
            });
            break;
        }
    }
    return { 
        name, 
        type, 
        typeTokens,
        isOut, 
        isOptional, 
        isCoerce, 
        isSkip,
        template, 
        arrayCount, 
        arrayCountExpression,
        arrayCountToken
    };
}

function parseFnAfterParameters(parser: UcParser, token: Token)
{
    const fn = parser.lastFn;
    switch (token.text){
    case "{":
        fn.bodyFirstToken = token;
        fn.bodyLastToken = token;
        parser.rootFn = parseStatement;
        break;
    case ";":
        // missing body, don't set body tokens
        parser.rootFn = parseNoneState;
        break;
    }
}
