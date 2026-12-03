import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { difficulties } from '../constants/difficulties';
import { techniques } from '../constants/techniques';
import { combatStyles, techniques } from '../constants/techniques';
import type { CombatStyle } from '../constants/techniques';

import {
    Combo,
    deleteCombo,
    getCombos,
    saveCombo,
    updateCombo,
} from '../repositories/comboRepository';

import {
    Button,
    Card,
    Field,
    Label,
    Page,
    Title,
    s,
} from '../components/CoachUI';

export default function ComboBuilder() {
    const [combo, setCombo] = useState<string[]>([]);
    const [name, setName] = useState('');
    const [notes, setNotes] = useState('');
    const [difficulty, setDifficulty] = useState('');
    const [style, setStyle] = useState<'All styles' | CombatStyle>('All styles');
    const [rows, setRows] = useState<Combo[]>([]);
    const [editing, setEditing] = useState<Combo>();
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const refresh = useCallback(async () => {
        try {
            setRows(await getCombos());
            setError('');
        } catch (e) {
            setError(String(e));
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            void refresh();
        }, [refresh])
    );

    const clear = () => {
        setCombo([]);
        setName('');
        setNotes('');
        setDifficulty('');
        setStyle('All styles');
        setEditing(undefined);
        setError('');
    };

    const act = async (fn: () => Promise<unknown>) => {
        if (busy) return;

        setBusy(true);

        try {
            await fn();
            await refresh();
        } catch (e) {
            setError(String(e));
        } finally {
            setBusy(false);
        }
    };

    const submit = () => {
        if (!name.trim() || !combo.length) {
            setError('Enter a name and at least one technique.');
            return;
        }

        void act(async () => {
            if (editing) {
                await updateCombo({
                    ...editing,
                    name: name.trim(),
                    techniques: combo,
                    notes,
                    difficulty,
                    style,
                });
            } else {
                await saveCombo(
                    name.trim(),
                    combo,
                    notes,
                    difficulty,
                    style
                );
            }

            clear();
        });
    };

    return (
        <Page>
            <Title>Build combination</Title>

            <Card>
                <Label>
                    {combo.join(' → ') || 'Select your techniques'}
                </Label>

                <View style={s.row}>
                    <Button
                        title="Undo"
                        secondary
                        disabled={combo.length === 0}
                        onPress={() =>
                            setCombo(v => v.slice(0, -1))
                        }
                    />

                    <Button
                        title="Clear"
                        secondary
                        onPress={clear}
                    />
                </View>

                <Field
                    label="Name"
                    value={name}
                    onChange={setName}
                />

                <View>
                    <Label>Difficulty</Label>

                    <View style={s.row}>
                        {difficulties.map(item => (
                            <Button
                                key={item.value}
                                title={item.label}
                                secondary={difficulty !== item.value}
                                onPress={() =>
                                    setDifficulty(
                                        difficulty === item.value
                                            ? ''
                                            : item.value
                                    )
                                }
                            />
                        ))}
                    </View>
                </View>

                <View>
                    <Label>Combat style</Label>

                    <View style={s.row}>
                        {combatStyles.map(item => (
                            <Button
                                key={item}
                                title={item}
                                secondary={style !== item}
                                onPress={() => setStyle(item)}
                            />
                        ))}
                    </View>
                </View>

                <Field
                    label="Notes"
                    value={notes}
                    onChange={setNotes}
                    multiline
                />

                <Button
                    title={editing ? 'Update combo' : 'Save combo'}
                    disabled={busy}
                    onPress={submit}
                />
            </Card>

            {error !== '' && (
                <Label>{error}</Label>
            )}

            {Object.entries(techniques).map(([category, items]) => {
                const filteredItems = style === 'All styles'
                    ? items
                    : items.filter(item => item.styles.includes(style));

                if (filteredItems.length === 0) return null;

                return (
                    <View key={category}>
                        <Label>{category.toUpperCase()}</Label>

                        <View style={s.row}>
                            {filteredItems.map(item => (
                                <Button
                                    key={item.name}
                                    title={item.name}
                                    secondary
                                    onPress={() =>
                                        setCombo(v => [...v, item.name])
                                    }
                                />
                            ))}
                        </View>
                    </View>
                );
            })}

            <Title>Saved combinations</Title>

            {rows.map(r => (
                <Card key={r.id}>
                    <Label>
                        {r.favourite ? '★ ' : ''}
                        {r.name}
                    </Label>

                    <Label>
                        Difficulty: {r.difficulty || 'Not specified'}
                    </Label>

                    <Label>
                        Style: {r.style || 'Not specified'}
                    </Label>

                    <Label>
                        {r.techniques.join(' → ')}
                    </Label>

                    {r.notes ? (
                        <Label>{r.notes}</Label>
                    ) : null}

                    <View style={s.row}>
                        <Button
                            title="Edit / reuse"
                            secondary
                            onPress={() => {
                                setEditing(r);
                                setName(r.name);
                                setCombo([...r.techniques]);
                                setNotes(r.notes ?? '');
                                setDifficulty(r.difficulty ?? '');
                                setStyle(
                                    (combatStyles as readonly string[]).includes(r.style)
                                        ? r.style as 'All styles' | CombatStyle
                                        : 'All styles'
                                );
                                setError('');
                            }}
                        />

                        <Button
                            title={r.favourite ? 'Unstar' : 'Star'}
                            secondary
                            disabled={busy}
                            onPress={() =>
                                void act(() =>
                                    updateCombo({
                                        ...r,
                                        favourite: r.favourite ? 0 : 1,
                                    })
                                )
                            }
                        />

                        <Button
                            title="Delete"
                            secondary
                            disabled={busy}
                            onPress={() =>
                                Alert.alert(
                                    'Delete combination?',
                                    `Are you sure you want to delete "${r.name}"?`,
                                    [
                                        {
                                            text: 'Cancel',
                                            style: 'cancel',
                                        },
                                        {
                                            text: 'Delete',
                                            style: 'destructive',
                                            onPress: () =>
                                                void act(async () => {
                                                    await deleteCombo(r.id);

                                                    if (editing?.id === r.id) {
                                                        clear();
                                                    }
                                                }),
                                        },
                                    ]
                                )
                            }
                        />
                    </View>
                </Card>
            ))}
        </Page>
    );
}
