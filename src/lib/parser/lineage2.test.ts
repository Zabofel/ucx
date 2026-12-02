import { ucParseText } from './ucParse';
import { SemanticClass } from './token';
import { ClassDatabase } from '../typecheck/ClassDatabase';
import { renderFnDocumentationPrototypeToString, renderFnImplementationStubToString } from '../typecheck/renderDefinitonMarkdownLines';
import { ReturnStatementCheck } from '../lint/ast-rules/ReturnStatementCheck';
import { RedundantDefaultValue } from '../lint/ast-rules/RedundantDefaultValue';

test('Lineage 2 class decorators and native blocks preserve following declarations', () => {
    const ast = ucParseText(`class Test extends Object dynamicrecompile instanced hidecategories(Collision,Lighting);
cpptext { /* } */ virtual void Test() { if (Ready) { Work(); } } }
var int Count;
protected function Run() { Count = 1; }`);
    expect(ast.errors).toEqual([]);
    expect(ast.variables[0].name?.text).toBe('Count');
    expect(ast.functions[0].name?.text).toBe('Run');
});

test('Lineage 2 qualified types, delegate parameters and local arrays', () => {
    const ast = ucParseText(`class Test;
var UIPacket.Record Packet;
var array<UIPacket.Record> Packets;
delegate int Compare(UIPacket.Record A, optional out array<UIPacket.Record> B);
function array<UIPacket.Record> GetRecords() {
    local array<UIPacket.Record> Records;
    local UIPacket.Record Entry;
    return Records;
}`);
    expect(ast.errors).toEqual([]);
    expect(ast.variables[0].type?.text).toBe('Record');
    expect(ast.variables[0].name?.text).toBe('Packet');
    expect(ast.variables[1].template?.text).toBe('Record');
    expect(ast.functions[0].fnArgs[0].type?.text).toBe('Record');
    expect(ast.functions[0].fnArgs[1].template?.text).toBe('Record');
    expect(ast.functions[0].fnArgs[1].isOut).toBe(true);
    expect(ast.functions[1].returnType?.text).toBe('array');
    expect(ast.functions[1].locals[0].type?.text).toBe('array');
    expect(ast.functions[1].locals[0].name?.text).toBe('Records');
    expect(ast.functions[1].locals[1].type?.text).toBe('Record');
});

test('struct enum and comma declarations keep each variable in its container', () => {
    const ast = ucParseText(`class Test;
struct Data { enum Kind { One, Two }; var int X, Y[4]; };
var int A[2], B, C[3];`);
    expect(ast.errors).toEqual([]);
    expect(ast.structs[0].members.map(v => v.name?.text)).toEqual(['X','Y']);
    expect(ast.structs[0].members.map(v => v.arrayCount)).toEqual([null,4]);
    expect(ast.variables.map(v => v.name?.text)).toEqual(['A','B','C']);
    expect(ast.variables.map(v => v.arrayCount)).toEqual([2,null,3]);
});

test('unterminated native blocks still report an error', () => {
    expect(ucParseText('class Test; cpptext { void Run() { }').errors.length).toBe(1);
});

test('unknown class decorators still report an error', () => {
    expect(ucParseText('class Test bogusmodifier;').errors.length).toBe(1);
});

test('generic return types do not interfere with less-than operators', () => {
    const ast = ucParseText(`class Test; native(150) static final operator(24) bool <(int A, int B);
native(151) static final operator(24) bool >(int A, int B);`);
    expect(ast.errors).toEqual([]);
    expect(ast.functions.map(f => f.name?.text)).toEqual(['<','>']);
});

test('unfinished generic return types still report an error', () => {
    expect(ucParseText('class Test; function array<int Read();').errors).toHaveLength(1);
});

test('function signatures preserve delegate, generic and qualified types', () => {
    const ast = ucParseText(`class Test;
delegate array<Owner.Record> OnRecords(Owner.Record Value, optional out array<Owner.Record> Values);
function Owner.Record GetRecord() { return Value; }`);
    expect(ast.errors).toEqual([]);
    expect(renderFnDocumentationPrototypeToString(ast, undefined, ast.functions[0])).toBe(
        'delegate array<Owner.Record> Test.OnRecords(Owner.Record Value, out optional array<Owner.Record> Values)'
    );
    expect(renderFnImplementationStubToString(ast.functions[1])).toMatch(/^function Owner\.Record GetRecord\(\)/);
});

test('qualified types resolve in their owning class across declaration positions', () => {
    const owner = ucParseText('class Owner; struct Record { var int Id; }; enum Kind { First };');
    const source = ucParseText(`class Test;
struct Record { var int OtherId; };
var Owner.Record Single;
var array<Owner.Record> Many;
function Owner.Record GetRecord(Owner.Record Value, array<Owner.Record> Values) {
    local Owner.Record Item;
    local array<Owner.Record> Items;
    return Value;
}
function Owner.Kind GetKind();`);
    expect(source.errors).toEqual([]);
    const db = new ClassDatabase();
    db.updateAst('Owner.uc', owner, 1);
    db.updateAst('Test.uc', source, 1);
    const typeReferences = source.tokens.filter(token =>
        source.tokens[token.index - 2]?.text === 'Owner' && source.tokens[token.index - 1]?.text === '.'
    );
    expect(typeReferences).toHaveLength(8);
    for (const token of typeReferences) {
        const definition = db.findDefinition(db.findSymbolToken('Test.uc', token.line, token.position));
        expect(definition.uri).toBe('Owner.uc');
        expect(definition.token?.text).toBe(token.text);
    }
});

test('returns in state functions belong to the function body', () => {
    const ast = ucParseText(`class Test;
state Typing {
    function bool HandleKey() { if (Ready) { return true; } return false; }
Begin:
    HandleKey();
}`);
    expect(ast.errors).toEqual([]);
    const state = ast.states[0];
    expect(state.functions[0].body.map(statement => statement.op?.text)).toEqual(['if', 'return']);
    expect(state.body.map(statement => statement.op?.text)).toEqual([':', 'HandleKey']);
    expect(new ReturnStatementCheck().lint(ast)).toBe(null);
});

test('logical operators and shifts follow native precedence', () => {
    const ast = ucParseText('function Test() { if (A && !B || Bits >>> 2 == 1) Work(); }');
    expect(ast.errors).toEqual([]);
    expect(ast.tokens.find(token => token.text === '>>>')?.type).toBe(SemanticClass.Operator);
    expect(ast.functions[0].body[0].args[0]).toMatchObject({
        op: { text: '||' },
        args: [
            { op: { text: '&&' }, args: [{ text: 'A' }, { op: { text: '!' } }] },
            { op: { text: '==' }, args: [{ op: { text: '>>>' } }, { text: '1' }] },
        ],
    });
});

test('default formatting preserves indexed assignments and removes only the redundant property', () => {
    const ast = ucParseText(`class Test;
var array<Vector> ExitPositions;
var bool Enabled;
var int Count;
defaultproperties {
    ExitPositions(0)=none
    Enabled=false; Count=2
}`);
    expect(ast.errors).toEqual([]);
    expect(new RedundantDefaultValue().lint(ast)).toMatchObject([
        { line: 6, position: 4, length: 'Enabled=false;'.length, fixedText: '' },
    ]);
});
